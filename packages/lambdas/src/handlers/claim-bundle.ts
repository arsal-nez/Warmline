/**
 * HP0 — the double-claim race. A claim is a single conditional `UpdateItem`.
 * DynamoDB serializes per-item writes, so of N concurrent claimers exactly one
 * wins and the rest get ConditionalCheckFailedException, which we return as a
 * typed ALREADY_CLAIMED result. The `version` guard also rejects a stale client.
 */
import { UpdateCommand } from "@aws-sdk/lib-dynamodb";
import type { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { type Bundle, bundleKey, pointChannel } from "@warmline/shared";
import { z } from "zod";
import { type Claims, assertGroup, assertOwns } from "../lib/authz.js";
import { TABLE, doc, isConditionalCheckFailed } from "../lib/ddb.js";
import { ValidationError } from "../lib/errors.js";
import { type PublishFn, liveEvent, publishLive } from "../lib/publish.js";

export const ClaimInputSchema = z.object({
  pointId: z.string().min(1),
  bundleId: z.string().min(1),
  runId: z.string().min(1),
  volunteerId: z.string().min(1),
  expectedVersion: z.number().int().nonnegative(),
});
export type ClaimInput = z.infer<typeof ClaimInputSchema>;

export interface ClaimBundleDeps {
  doc: DynamoDBDocumentClient;
  tableName: string;
  publish: PublishFn;
}

const defaultDeps: ClaimBundleDeps = {
  doc,
  tableName: TABLE,
  publish: publishLive,
};

export type ClaimBundleResult =
  | { ok: true; bundle: Bundle }
  | { ok: false; reason: "ALREADY_CLAIMED" };

export async function claimBundle(
  rawInput: ClaimInput,
  claims: Claims,
  deps: ClaimBundleDeps = defaultDeps,
): Promise<ClaimBundleResult> {
  // Authorization first: only a runner may claim, and only as themselves.
  assertGroup(claims, "runner");
  const parsed = ClaimInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(parsed.error.message);
  }
  const input = parsed.data;
  assertOwns(claims, input.volunteerId);

  const key = bundleKey(input.pointId, input.bundleId);

  try {
    const res = await deps.doc.send(
      new UpdateCommand({
        TableName: deps.tableName,
        Key: key,
        // The guard: nobody holds it AND the version matches AND it is available.
        ConditionExpression:
          "attribute_not_exists(claimedBy) AND #v = :expected AND claimStatus = :available",
        UpdateExpression:
          "SET claimedBy = :vol, claimRun = :run, claimStatus = :reserved, #v = #v + :one, updatedAt = :now",
        ExpressionAttributeNames: { "#v": "version" },
        ExpressionAttributeValues: {
          ":vol": input.volunteerId,
          ":run": input.runId,
          ":reserved": "RESERVED",
          ":available": "AVAILABLE",
          ":expected": input.expectedVersion,
          ":one": 1,
          ":now": new Date().toISOString(),
        },
        ReturnValues: "ALL_NEW",
      }),
    );

    const bundle = res.Attributes as Bundle;
    await deps.publish(
      pointChannel(input.pointId),
      liveEvent("BUNDLE_CLAIMED", bundle),
    );
    return { ok: true, bundle };
  } catch (err) {
    if (isConditionalCheckFailed(err)) {
      // Someone else won, or the client's version was stale.
      return { ok: false, reason: "ALREADY_CLAIMED" };
    }
    throw err;
  }
}
