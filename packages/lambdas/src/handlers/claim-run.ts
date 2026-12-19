/**
 * HP0b — claiming several bundles for one run, atomically and idempotently.
 *
 * `TransactWriteItems` makes the whole set succeed or fail together: if any one
 * bundle is already taken or version-stale, nothing is reserved. A
 * `ClientRequestToken` derived from the run + volunteer makes a retry a no-op,
 * so a flaky network or an offline replay cannot double-apply.
 *
 * Note: unlike the blueprint sketch, we do NOT put a `ttl` on the bundle item —
 * DynamoDB TTL would then delete real inventory. Reservation expiry is modelled
 * by separate reservation items with their own TTL (see the reserve handler).
 */
import { TransactWriteCommand } from "@aws-sdk/lib-dynamodb";
import type { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { bundleKey } from "@warmline/shared";
import { z } from "zod";
import { type Claims, assertGroup, assertOwns } from "../lib/authz.js";
import { TABLE, doc, isTransactionCanceled } from "../lib/ddb.js";
import { ValidationError } from "../lib/errors.js";

export const BundleRefSchema = z.object({
  pointId: z.string().min(1),
  bundleId: z.string().min(1),
  expectedVersion: z.number().int().nonnegative(),
});
export type BundleRef = z.infer<typeof BundleRefSchema>;

export interface ClaimRunDeps {
  doc: DynamoDBDocumentClient;
  tableName: string;
}

const defaultDeps: ClaimRunDeps = { doc, tableName: TABLE };

export type ClaimRunResult =
  | { ok: true }
  | { ok: false; reason: "RUN_CONFLICT"; reasons?: unknown };

export async function claimRun(
  runId: string,
  volunteerId: string,
  bundles: BundleRef[],
  claims: Claims,
  deps: ClaimRunDeps = defaultDeps,
): Promise<ClaimRunResult> {
  assertGroup(claims, "runner");
  assertOwns(claims, volunteerId);

  const parsed = z.array(BundleRefSchema).min(1).max(100).safeParse(bundles);
  if (!parsed.success) {
    throw new ValidationError(parsed.error.message);
  }
  const items = parsed.data;

  try {
    await deps.doc.send(
      new TransactWriteCommand({
        // Idempotent: a retry with the same token has no extra effect.
        ClientRequestToken: `claim#${runId}#${volunteerId}`,
        TransactItems: items.map((b) => ({
          Update: {
            TableName: deps.tableName,
            Key: bundleKey(b.pointId, b.bundleId),
            ConditionExpression:
              "attribute_not_exists(claimedBy) AND #v = :expected AND claimStatus = :available",
            // No volatile fields (e.g. a timestamp): the request must be
            // byte-identical across retries for the ClientRequestToken to
            // dedupe them. Timing is captured by the stream-driven ledger.
            UpdateExpression:
              "SET claimedBy = :vol, claimRun = :run, claimStatus = :reserved, #v = #v + :one",
            ExpressionAttributeNames: { "#v": "version" },
            ExpressionAttributeValues: {
              ":vol": volunteerId,
              ":run": runId,
              ":reserved": "RESERVED",
              ":available": "AVAILABLE",
              ":expected": b.expectedVersion,
              ":one": 1,
            },
          },
        })),
      }),
    );
    return { ok: true };
  } catch (err) {
    if (isTransactionCanceled(err)) {
      const reasons = (err as { CancellationReasons?: unknown }).CancellationReasons;
      return { ok: false, reason: "RUN_CONFLICT", reasons };
    }
    throw err;
  }
}
