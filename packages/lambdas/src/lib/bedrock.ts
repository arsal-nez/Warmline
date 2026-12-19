/**
 * Bedrock Nova multimodal intake: look at a donation photo and propose counted
 * items. The model only ever *proposes* — a human confirms before stock changes
 * (see intake-confirm). Model output is untrusted, so parseIntakeItems validates
 * every field and silently drops anything that doesn't fit the domain.
 */
import {
  BedrockRuntimeClient,
  InvokeModelCommand,
} from "@aws-sdk/client-bedrock-runtime";
import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { ConditionSchema, ItemTypeSchema } from "@warmline/shared";
import { z } from "zod";

export const IntakeItemSchema = z.object({
  type: ItemTypeSchema,
  count: z.number().int().positive(),
  condition: ConditionSchema,
});
export type IntakeItem = z.infer<typeof IntakeItemSchema>;

/** Default Nova model; confirm against the account's enabled models at deploy. */
export const INTAKE_MODEL = process.env.BEDROCK_INTAKE_MODEL ?? "amazon.nova-lite-v1:0";

const INTAKE_PROMPT =
  "You are logging donated winter clothing from a photo. Return ONLY a JSON array " +
  "of items, each {\"type\",\"count\",\"condition\"}. type is one of the known item " +
  "types; condition is new, good, or worn. Count only what you can clearly see. " +
  "Never invent counts — if unsure, omit the item. Return [] if you cannot tell.";

/**
 * Pull the first JSON array out of the model's text and keep only valid items.
 * Any parse or validation failure yields an empty proposal — never a throw,
 * never a bogus item.
 */
export function parseIntakeItems(raw: string): IntakeItem[] {
  const match = raw.match(/\[[\s\S]*\]/);
  if (!match) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(match[0]);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const items: IntakeItem[] = [];
  for (const candidate of parsed) {
    const result = IntakeItemSchema.safeParse(candidate);
    if (result.success) items.push(result.data);
  }
  return items;
}

const bedrock = new BedrockRuntimeClient({});
const s3 = new S3Client({});

/** Default invoke: fetch the photo from S3 and ask Nova to read it. */
export async function invokeNovaIntake(photoKey: string): Promise<string> {
  const bucket = process.env.PHOTOS_BUCKET ?? "";
  const obj = await s3.send(
    new GetObjectCommand({ Bucket: bucket, Key: photoKey }),
  );
  const bytes = await obj.Body?.transformToByteArray();
  const format = photoKey.endsWith(".png") ? "png" : photoKey.endsWith(".webp") ? "webp" : "jpeg";

  const body = {
    schemaVersion: "messages-v1",
    messages: [
      {
        role: "user",
        content: [
          { image: { format, source: { bytes: Buffer.from(bytes ?? []).toString("base64") } } },
          { text: INTAKE_PROMPT },
        ],
      },
    ],
    inferenceConfig: { maxTokens: 500, temperature: 0 },
  };

  const res = await bedrock.send(
    new InvokeModelCommand({
      modelId: INTAKE_MODEL,
      contentType: "application/json",
      accept: "application/json",
      body: JSON.stringify(body),
    }),
  );
  const decoded = JSON.parse(new TextDecoder().decode(res.body)) as {
    output?: { message?: { content?: { text?: string }[] } };
  };
  return decoded.output?.message?.content?.[0]?.text ?? "";
}
