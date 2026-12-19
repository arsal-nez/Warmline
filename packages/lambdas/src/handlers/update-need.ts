/**
 * Update a shelter need. Guarded by the need's version, so a change made while
 * someone else was editing (or while a runner was en route) fails cleanly as a
 * StaleVersionError rather than silently clobbering.
 */
import { UpdateCommand } from "@aws-sdk/lib-dynamodb";
import {
  type Need,
  NeedStatusSchema,
  UrgencySchema,
  needKey,
  shelterChannel,
} from "@warmline/shared";
import { z } from "zod";
import { type Claims, assertAnyGroup } from "../lib/authz.js";
import { TABLE, doc, isConditionalCheckFailed } from "../lib/ddb.js";
import { StaleVersionError, ValidationError } from "../lib/errors.js";
import { liveEvent, publishLive } from "../lib/publish.js";
import type { NeedsDeps } from "./post-need.js";

const defaultDeps: NeedsDeps = { doc, tableName: TABLE, publish: publishLive };

export const UpdateNeedSchema = z.object({
  shelterId: z.string().min(1),
  needId: z.string().min(1),
  expectedVersion: z.number().int().nonnegative(),
  qty: z.number().int().positive().optional(),
  urgency: UrgencySchema.optional(),
  status: NeedStatusSchema.optional(),
});
export type UpdateNeedInput = z.infer<typeof UpdateNeedSchema>;

export async function updateNeed(
  raw: unknown,
  claims: Claims,
  deps: NeedsDeps = defaultDeps,
): Promise<{ need: Need }> {
  assertAnyGroup(claims, ["shelter", "organizer"]);
  const parsed = UpdateNeedSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ValidationError(parsed.error.message);
  }
  const { shelterId, needId, expectedVersion, qty, urgency, status } = parsed.data;

  const sets = ["#v = #v + :one", "updatedAt = :now"];
  const names: Record<string, string> = { "#v": "version" };
  const values: Record<string, unknown> = {
    ":one": 1,
    ":now": new Date().toISOString(),
    ":expected": expectedVersion,
  };
  if (qty !== undefined) {
    sets.push("qty = :qty");
    values[":qty"] = qty;
  }
  if (urgency !== undefined) {
    sets.push("urgency = :urg");
    values[":urg"] = urgency;
  }
  if (status !== undefined) {
    sets.push("#st = :status");
    names["#st"] = "status";
    values[":status"] = status;
  }

  try {
    const res = await deps.doc.send(
      new UpdateCommand({
        TableName: deps.tableName,
        Key: needKey(shelterId, needId),
        ConditionExpression: "#v = :expected",
        UpdateExpression: `SET ${sets.join(", ")}`,
        ExpressionAttributeNames: names,
        ExpressionAttributeValues: values,
        ReturnValues: "ALL_NEW",
      }),
    );
    const need = res.Attributes as Need;
    await deps.publish(shelterChannel(shelterId), liveEvent("NEED_UPDATED", need));
    return { need };
  } catch (err) {
    if (isConditionalCheckFailed(err)) {
      throw new StaleVersionError(
        `need ${needId} changed since version ${expectedVersion}`,
      );
    }
    throw err;
  }
}
