/**
 * Intake proposal: turn a free-text donation description into counted items.
 *
 * "Agents propose; the guard disposes" — this only ever *suggests*; a volunteer
 * confirms before the single writer creates stock. It uses Bedrock when a model
 * invoke is available and yields valid items, and otherwise falls back to a
 * deterministic local parser so intake still works when Bedrock inference is
 * unavailable (e.g. a restricted account). The source is reported so the UI can
 * say honestly where a suggestion came from.
 */
import { type IntakeItem, IntakeItemSchema, parseIntakeItems } from "@warmline/lambdas";
import { CONDITIONS, ITEM_TYPES } from "@warmline/shared";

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
 * item; a segment with no recognizable item type is skipped (never a bogus item,
 * mirroring the model-output discipline in parseIntakeItems). Count defaults to 1
 * and condition to "good" when not stated.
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

export interface ProposeDeps {
  /** Real Bedrock call: description in, model's raw text out. Omit for none. */
  invokeBedrock?: (text: string) => Promise<string>;
}

export interface ProposeResult {
  items: IntakeItem[];
  source: "bedrock" | "local";
}

/**
 * Propose counted items from a description. Uses Bedrock when an invoke is given
 * and it yields at least one valid item; otherwise (no invoke, an error, or an
 * empty result) falls back to the local parser.
 */
export async function proposeIntakeText(
  text: string,
  deps: ProposeDeps = {},
): Promise<ProposeResult> {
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
