/**
 * Post a shelter need. Needs are versioned from the start so later edits ride
 * the same optimistic-concurrency guard as everything else.
 */
import { PutCommand } from "@aws-sdk/lib-dynamodb";
import type { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import {
  ItemTypeSchema,
  type Need,
  UrgencySchema,
  needKey,
  shelterChannel,
} from "@warmline/shared";
import { z } from "zod";
import { type Claims, assertAnyGroup } from "../lib/authz.js";
import { TABLE, doc } from "../lib/ddb.js";
import { ValidationError } from "../lib/errors.js";
import { type PublishFn, liveEvent, publishLive } from "../lib/publish.js";

export const PostNeedSchema = z.object({
  shelterId: z.string().min(1),
  type: ItemTypeSchema,
  qty: z.number().int().positive(),
  urgency: UrgencySchema,
});
export type PostNeedInput = z.infer<typeof PostNeedSchema>;

export interface NeedsDeps {
  doc: DynamoDBDocumentClient;
  tableName: string;
  publish: PublishFn;
  randomId?: () => string;
}

const defaultDeps: NeedsDeps = { doc, tableName: TABLE, publish: publishLive };

export async function postNeed(
  raw: unknown,
  claims: Claims,
  deps: NeedsDeps = defaultDeps,
): Promise<{ need: Need }> {
  assertAnyGroup(claims, ["shelter", "organizer"]);
  const parsed = PostNeedSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ValidationError(parsed.error.message);
  }
  const needId = (deps.randomId ?? (() => globalThis.crypto.randomUUID()))();
  const need: Need = {
    ...parsed.data,
    needId,
    version: 0,
    status: "OPEN",
    updatedAt: new Date().toISOString(),
  };

  await deps.doc.send(
    new PutCommand({
      TableName: deps.tableName,
      Item: { ...needKey(need.shelterId, needId), ...need },
      ConditionExpression: "attribute_not_exists(sk)",
    }),
  );
  await deps.publish(shelterChannel(need.shelterId), liveEvent("NEED_POSTED", need));
  return { need };
}
