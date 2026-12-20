/**
 * Deliver a claimed bundle — the last step of the loop. A single conditional
 * `UpdateItem` flips RESERVED/IN_TRANSIT → DELIVERED, guarded so only the runner
 * who holds the bundle can deliver it, only at the version they last saw, and
 * only while it is still out for delivery. A loser or a stale client gets a typed
 * NOT_DELIVERABLE rather than clobbering someone else's state.
 */
import { UpdateCommand } from "@aws-sdk/lib-dynamodb";
import type { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import { type Bundle, bundleKey, pointChannel } from "@warmline/shared";
import { z } from "zod";
import { type Claims, assertGroup, assertOwns } from "../lib/authz.js";
import { TABLE, doc, isConditionalCheckFailed } from "../lib/ddb.js";
import { ValidationError } from "../lib/errors.js";
import { type PublishFn, liveEvent, publishLive } from "../lib/publish.js";

export const DeliverInputSchema = z.object({
  pointId: z.string().min(1),
  bundleId: z.string().min(1),
  volunteerId: z.string().min(1),
  expectedVersion: z.number().int().nonnegative(),
});
export type DeliverInput = z.infer<typeof DeliverInputSchema>;

export interface DeliverBundleDeps {
  doc: DynamoDBDocumentClient;
  tableName: string;
  publish: PublishFn;
}

const defaultDeps: DeliverBundleDeps = {
  doc,
  tableName: TABLE,
  publish: publishLive,
};

export type DeliverBundleResult =
  | { ok: true; bundle: Bundle }
  | { ok: false; reason: "NOT_DELIVERABLE" };

export async function deliverBundle(
  rawInput: DeliverInput,
  claims: Claims,
  deps: DeliverBundleDeps = defaultDeps,
): Promise<DeliverBundleResult> {
  // Only a runner may deliver, and only as themselves (organizers may override).
  assertGroup(claims, "runner");
  const parsed = DeliverInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(parsed.error.message);
  }
  const input = parsed.data;
  assertOwns(claims, input.volunteerId);

  try {
    const res = await deps.doc.send(
      new UpdateCommand({
        TableName: deps.tableName,
        Key: bundleKey(input.pointId, input.bundleId),
        // The guard: this runner holds it AND the version matches AND it is still
        // out for delivery (reserved or in transit).
        ConditionExpression:
          "claimedBy = :vol AND #v = :expected AND claimStatus IN (:reserved, :intransit)",
        UpdateExpression:
          "SET claimStatus = :delivered, #v = #v + :one, updatedAt = :now",
        ExpressionAttributeNames: { "#v": "version" },
        ExpressionAttributeValues: {
          ":vol": input.volunteerId,
          ":delivered": "DELIVERED",
          ":reserved": "RESERVED",
          ":intransit": "IN_TRANSIT",
          ":expected": input.expectedVersion,
          ":one": 1,
          ":now": new Date().toISOString(),
        },
        ReturnValues: "ALL_NEW",
      }),
    );

    const bundle = res.Attributes as Bundle;
    await deps.publish(pointChannel(input.pointId), liveEvent("BUNDLE_UPDATED", bundle));
    return { ok: true, bundle };
  } catch (err) {
    if (isConditionalCheckFailed(err)) {
      return { ok: false, reason: "NOT_DELIVERABLE" };
    }
    throw err;
  }
}
