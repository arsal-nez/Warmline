/**
 * Intake: the Nova agent *proposes* counted items from a photo; a volunteer
 * confirms; only then does the single writer create stock. "Agents propose; the
 * guard disposes." proposeIntake never writes; confirmIntake is the only writer.
 */
import { PutCommand } from "@aws-sdk/lib-dynamodb";
import type { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { type Bundle, bundleKey, pointChannel } from "@warmline/shared";
import { z } from "zod";
import { type Claims, assertAnyGroup } from "../lib/authz.js";
import {
  type IntakeItem,
  IntakeItemSchema,
  invokeNovaIntake,
  parseIntakeItems,
} from "../lib/bedrock.js";
import { TABLE, doc } from "../lib/ddb.js";
import { ValidationError } from "../lib/errors.js";
import { type PublishFn, liveEvent, publishLive } from "../lib/publish.js";

export interface ProposeDeps {
  invoke: (photoKey: string) => Promise<string>;
}

const defaultProposeDeps: ProposeDeps = { invoke: invokeNovaIntake };

export async function proposeIntake(
  input: { photoKey: string },
  deps: ProposeDeps = defaultProposeDeps,
): Promise<{ items: IntakeItem[] }> {
  const raw = await deps.invoke(input.photoKey);
  return { items: parseIntakeItems(raw) };
}

export const ConfirmIntakeSchema = z.object({
  pointId: z.string().min(1),
  items: z.array(IntakeItemSchema),
});
export type ConfirmIntakeInput = z.infer<typeof ConfirmIntakeSchema>;

export interface ConfirmDeps {
  doc: DynamoDBDocumentClient;
  tableName: string;
  publish: PublishFn;
  randomId?: () => string;
}

const defaultConfirmDeps: ConfirmDeps = {
  doc,
  tableName: TABLE,
  publish: publishLive,
};

export async function confirmIntake(
  raw: unknown,
  claims: Claims,
  deps: ConfirmDeps = defaultConfirmDeps,
): Promise<{ bundles: Bundle[] }> {
  assertAnyGroup(claims, ["collection", "organizer"]);
  const parsed = ConfirmIntakeSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ValidationError(parsed.error.message);
  }
  const { pointId, items } = parsed.data;
  const randomId = deps.randomId ?? (() => globalThis.crypto.randomUUID());
  const now = new Date().toISOString();

  const bundles: Bundle[] = [];
  for (const item of items) {
    const bundleId = randomId();
    const bundle: Bundle = {
      pointId,
      bundleId,
      type: item.type,
      count: item.count,
      condition: item.condition,
      version: 0,
      claimStatus: "AVAILABLE",
      updatedAt: now,
    };
    await deps.doc.send(
      new PutCommand({
        TableName: deps.tableName,
        Item: { ...bundleKey(pointId, bundleId), ...bundle },
        ConditionExpression: "attribute_not_exists(sk)",
      }),
    );
    bundles.push(bundle);
  }

  if (bundles.length > 0) {
    await deps.publish(
      pointChannel(pointId),
      liveEvent("BUNDLE_ADDED", { pointId, bundles }),
    );
  }
  return { bundles };
}
