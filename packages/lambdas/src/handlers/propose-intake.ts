/**
 * Intake proposal from a free-text donation description. "Agents propose; the
 * guard disposes" — this only ever *suggests* counted items; a volunteer confirms
 * via confirmIntake (the single writer). It uses Bedrock when a model invoke is
 * available and yields valid items, and otherwise falls back to a deterministic
 * local parser so intake still works when Bedrock inference is unavailable. The
 * source is reported so the UI can say honestly where a suggestion came from.
 */
import {
  BedrockRuntimeClient,
  ConverseCommand,
} from "@aws-sdk/client-bedrock-runtime";
import { CONDITIONS, ITEM_TYPES } from "@warmline/shared";
import { type Claims, assertAnyGroup } from "../lib/authz.js";
import { type IntakeItem, IntakeItemSchema, parseIntakeItems } from "../lib/bedrock.js";

/** A type matches a segment when every hyphen-separated word appears in it. */
function typeMatches(lower: string, type: string): boolean {
  return type.split("-").every((word) => lower.includes(word));
}

// Prefer the most specific type (most words) so "kids blanket" beats "blanket".
const TYPES_BY_SPECIFICITY = [...ITEM_TYPES].sort(
  (a, b) => b.split("-").length - a.split("-").length,
);

/**
 * Parse a donation description into counted items, deterministically and with no
 * network. Each comma/semicolon/newline-separated segment yields at most one
 * item; a segment with no recognizable item type is skipped (never a bogus item).
 * Count defaults to 1 and condition to "good" when not stated.
 */
export function parseDonationText(text: string): IntakeItem[] {
  const items: IntakeItem[] = [];
  for (const segment of text.split(/[,;\n]+/)) {
    const lower = segment.toLowerCase();
    const type = TYPES_BY_SPECIFICITY.find((t) => typeMatches(lower, t));
    if (!type) continue;
    const countMatch = lower.match(/\d+/);
    const count = countMatch ? Number.parseInt(countMatch[0], 10) : 1;
    const condition = CONDITIONS.find((c) => lower.includes(c)) ?? "good";
    const parsed = IntakeItemSchema.safeParse({ type, count, condition });
    if (parsed.success) items.push(parsed.data);
  }
  return items;
}

export interface ProposeTextDeps {
  /** Real Bedrock call: description in, model's raw text out. Omit for none. */
  invokeBedrock?: (text: string) => Promise<string>;
}

export interface ProposeTextResult {
  items: IntakeItem[];
  source: "bedrock" | "local";
}

export async function proposeIntakeText(
  text: string,
  deps: ProposeTextDeps = {},
): Promise<ProposeTextResult> {
  if (deps.invokeBedrock) {
    try {
      const items = parseIntakeItems(await deps.invokeBedrock(text));
      if (items.length > 0) return { items, source: "bedrock" };
    } catch {
      /* fall through to the local parser */
    }
  }
  return { items: parseDonationText(text), source: "local" };
}

/** Default Nova text model; override with BEDROCK_INTAKE_MODEL. */
export const PROPOSE_MODEL = process.env.BEDROCK_INTAKE_MODEL ?? "amazon.nova-lite-v1:0";

const bedrock = new BedrockRuntimeClient({});

/** Ask Bedrock Nova (text) to normalize a donation description into JSON items. */
export async function invokeNovaText(text: string): Promise<string> {
  const prompt =
    "Log donated winter items from this description. Return ONLY a JSON array of " +
    '{"type","count","condition"}. type is one of ' +
    `${ITEM_TYPES.join(",")}; condition is ${CONDITIONS.join(", ")}. ` +
    "Omit anything you cannot tell.\n\nDescription: " +
    text;
  const res = await bedrock.send(
    new ConverseCommand({
      modelId: PROPOSE_MODEL,
      messages: [{ role: "user", content: [{ text: prompt }] }],
      inferenceConfig: { maxTokens: 300, temperature: 0 },
    }),
  );
  return res.output?.message?.content?.[0]?.text ?? "";
}

/**
 * Handler entry: authorize, then propose from the request's `text`. Bedrock is
 * used when BEDROCK_INTAKE_MODEL is set (prod), falling back to the local parser
 * on any model error.
 */
export async function proposeFromText(
  raw: unknown,
  claims: Claims,
): Promise<ProposeTextResult> {
  assertAnyGroup(claims, ["collection", "organizer"]);
  const text =
    raw && typeof (raw as { text?: unknown }).text === "string"
      ? (raw as { text: string }).text
      : "";
  const useBedrock = process.env.BEDROCK_INTAKE_MODEL !== undefined;
  return proposeIntakeText(text, useBedrock ? { invokeBedrock: invokeNovaText } : {});
}
