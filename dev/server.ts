/**
 * Local Warmline API server. Hosts the real guarded Lambda handlers over plain
 * HTTP, backed by DynamoDB Local, with a header-based dev identity and an SSE
 * channel that replaces AppSync Events. The browser talks to this exactly as it
 * would to the deployed API + live endpoint, so the whole app — the double-claim
 * race included — runs end to end on one machine. DEV ONLY.
 */
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { QueryCommand } from "@aws-sdk/lib-dynamodb";
import type { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import {
  assertAnyGroup,
  claimBundle,
  claimRun,
  confirmIntake,
  deliverBundle,
  errorToResponse,
  postNeed,
  updateNeed,
} from "@warmline/lambdas";
import { DASHBOARD_CHANNEL } from "@warmline/shared";
import type { Bundle, Need } from "@warmline/shared";
import { type AuditEntry, toAuditLine } from "./audit.js";
import { buildDevClaims } from "./dev-auth.js";
import { LiveBus } from "./live-bus.js";
import { type ProposeDeps, proposeIntakeText } from "./intake-propose.js";

/**
 * Optional real Bedrock text call for intake suggestions, enabled with
 * WARMLINE_BEDROCK=1 (and working AWS credentials for a Bedrock-enabled account).
 * Off by default so the local harness needs no cloud; when it throws — as it does
 * on a restricted account ("Operation not allowed") — proposeIntakeText falls
 * back to the deterministic local parser.
 */
function bedrockDeps(): ProposeDeps {
  if (process.env.WARMLINE_BEDROCK !== "1") return {};
  return {
    invokeBedrock: async (text: string) => {
      const { BedrockRuntimeClient, ConverseCommand } = await import(
        "@aws-sdk/client-bedrock-runtime"
      );
      const client = new BedrockRuntimeClient({
        region: process.env.AWS_REGION ?? "us-east-1",
      });
      const modelId = process.env.BEDROCK_INTAKE_MODEL ?? "amazon.nova-lite-v1:0";
      const prompt =
        "Log donated winter items from this description. Return ONLY a JSON array " +
        'of {"type","count","condition"}. type is one of ' +
        "adult-jacket,kids-jacket,adult-blanket,kids-blanket,sleeping-bag,socks,gloves,hat,other; " +
        "condition is new, good, or worn. Omit anything you cannot tell.\n\nDescription: " +
        text;
      const res = await client.send(
        new ConverseCommand({
          modelId,
          messages: [{ role: "user", content: [{ text: prompt }] }],
          inferenceConfig: { maxTokens: 300, temperature: 0 },
        }),
      );
      return res.output?.message?.content?.[0]?.text ?? "";
    },
  };
}

export interface ServerDeps {
  doc: DynamoDBDocumentClient;
  tableName: string;
  port?: number;
}

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET,POST,OPTIONS",
  "access-control-allow-headers":
    "content-type,authorization,x-warmline-sub,x-warmline-groups",
} as const;

function send(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { "content-type": "application/json", ...CORS });
  res.end(JSON.stringify(body));
}

async function readJson(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  const raw = Buffer.concat(chunks).toString("utf8");
  return raw ? JSON.parse(raw) : {};
}

/** Current bundles at a point, as domain objects (pk/sk stripped). */
async function listBundles(
  doc: DynamoDBDocumentClient,
  tableName: string,
  pointId: string,
): Promise<Bundle[]> {
  const res = await doc.send(
    new QueryCommand({
      TableName: tableName,
      KeyConditionExpression: "pk = :pk AND begins_with(sk, :sk)",
      ExpressionAttributeValues: { ":pk": `POINT#${pointId}`, ":sk": "BUNDLE#" },
    }),
  );
  return (res.Items ?? []).map(({ pk, sk, ...b }) => b as Bundle);
}

async function listNeeds(
  doc: DynamoDBDocumentClient,
  tableName: string,
  shelterId: string,
): Promise<Need[]> {
  const res = await doc.send(
    new QueryCommand({
      TableName: tableName,
      KeyConditionExpression: "pk = :pk AND begins_with(sk, :sk)",
      ExpressionAttributeValues: { ":pk": `SHELTER#${shelterId}`, ":sk": "NEED#" },
    }),
  );
  return (res.Items ?? []).map(({ pk, sk, ...n }) => n as Need);
}

export function startServer(deps: ServerDeps): { server: Server; bus: LiveBus; url: string } {
  const { doc, tableName } = deps;
  const port = deps.port ?? 8787;
  const bus = new LiveBus();
  const propose = bedrockDeps();

  // Audit log: a bounded ring buffer of recent mutations, broadcast live on the
  // dashboard channel. Every real write flows through `publish`, so deriving the
  // audit entry here captures them all in one place.
  const ledger: AuditEntry[] = [];
  let auditSeq = 0;
  const publish = (
    channel: string,
    event: Parameters<LiveBus["publish"]>[1],
  ): Promise<void> => {
    void bus.publish(channel, event);
    const line = toAuditLine(event);
    if (line) {
      const entry: AuditEntry = {
        id: `a${++auditSeq}`,
        at: event.at ?? new Date().toISOString(),
        ...line,
      };
      ledger.push(entry);
      if (ledger.length > 50) ledger.shift();
      void bus.publish(DASHBOARD_CHANNEL, {
        type: "DASHBOARD",
        payload: entry,
        at: entry.at,
      });
    }
    return Promise.resolve();
  };

  const server = createServer((req, res) => {
    void handle(req, res).catch((err) => {
      const mapped = errorToResponse(err);
      send(res, mapped.statusCode ?? 500, JSON.parse(mapped.body ?? "{}"));
    });
  });

  async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const url = new URL(req.url ?? "/", `http://localhost:${port}`);
    const path = url.pathname;

    if (req.method === "OPTIONS") {
      res.writeHead(204, CORS);
      res.end();
      return;
    }

    if (req.method === "GET" && path === "/health") {
      send(res, 200, { ok: true });
      return;
    }

    // Server-Sent Events: snapshot of current state, then live updates.
    if (req.method === "GET" && path === "/events") {
      const channel = url.searchParams.get("channel") ?? "";
      res.writeHead(200, {
        "content-type": "text/event-stream",
        "cache-control": "no-cache",
        connection: "keep-alive",
        ...CORS,
      });
      const write = (event: unknown) => res.write(`data: ${JSON.stringify(event)}\n\n`);

      // Replay current state so a freshly connected client is not blank.
      if (channel.startsWith("point/")) {
        const pointId = channel.slice("point/".length);
        const bundles = await listBundles(doc, tableName, pointId);
        write({ type: "BUNDLE_ADDED", payload: { pointId, bundles }, at: new Date().toISOString() });
      } else if (channel.startsWith("shelter/")) {
        const shelterId = channel.slice("shelter/".length);
        const needs = await listNeeds(doc, tableName, shelterId);
        write({ type: "NEED_UPDATED", payload: { shelterId, needs }, at: new Date().toISOString() });
      } else if (channel === DASHBOARD_CHANNEL) {
        // Replay recent activity so a freshly opened dashboard is not blank.
        for (const entry of ledger) {
          write({ type: "DASHBOARD", payload: entry, at: entry.at });
        }
      }

      const off = bus.subscribe(channel, write);
      const heartbeat = setInterval(() => res.write(": ping\n\n"), 25_000);
      req.on("close", () => {
        clearInterval(heartbeat);
        off();
      });
      return;
    }

    if (req.method === "POST" && path === "/claim-bundle") {
      const claims = buildDevClaims(req.headers);
      const body = await readJson(req);
      const result = await claimBundle(body as never, claims, { doc, tableName, publish });
      send(res, 200, result);
      return;
    }

    if (req.method === "POST" && path === "/deliver-bundle") {
      const claims = buildDevClaims(req.headers);
      const body = await readJson(req);
      const result = await deliverBundle(body as never, claims, { doc, tableName, publish });
      send(res, 200, result);
      return;
    }

    if (req.method === "POST" && path === "/claim-run") {
      const claims = buildDevClaims(req.headers);
      const body = (await readJson(req)) as {
        runId: string;
        volunteerId: string;
        bundles: never[];
      };
      const result = await claimRun(body.runId, body.volunteerId, body.bundles, claims, {
        doc,
        tableName,
      });
      send(res, 200, result);
      return;
    }

    if (req.method === "POST" && path === "/post-need") {
      const claims = buildDevClaims(req.headers);
      const body = await readJson(req);
      const result = await postNeed(body, claims, { doc, tableName, publish });
      send(res, 200, result);
      return;
    }

    if (req.method === "POST" && path === "/update-need") {
      const claims = buildDevClaims(req.headers);
      const body = await readJson(req);
      const result = await updateNeed(body, claims, { doc, tableName, publish });
      send(res, 200, result);
      return;
    }

    // Bedrock-backed intake suggestion from a free-text description. Suggests
    // only; the volunteer confirms via /confirm-intake, the single writer.
    if (req.method === "POST" && path === "/propose-intake") {
      const claims = buildDevClaims(req.headers);
      assertAnyGroup(claims, ["collection", "organizer"]);
      const body = (await readJson(req)) as { text?: string };
      const result = await proposeIntakeText(body.text ?? "", propose);
      send(res, 200, result);
      return;
    }

    if (req.method === "POST" && path === "/confirm-intake") {
      const claims = buildDevClaims(req.headers);
      const body = (await readJson(req)) as Record<string, unknown>;
      // The web intake screen posts a single item; the handler takes an items[].
      const input =
        "items" in body
          ? body
          : {
              pointId: body.pointId,
              items: [{ type: body.type, count: body.count, condition: body.condition }],
            };
      const { bundles } = await confirmIntake(input, claims, { doc, tableName, publish });
      send(res, 200, { bundles, bundle: bundles[0] });
      return;
    }

    send(res, 404, { ok: false, error: "NotFound" });
  }

  server.listen(port);
  return { server, bus, url: `http://localhost:${port}` };
}
