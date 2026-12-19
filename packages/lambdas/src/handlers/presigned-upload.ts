/**
 * Issue a presigned S3 PUT so a client can upload a donation / handoff photo
 * directly, without the photo passing through Lambda. Security:
 *  - content type is allow-listed to images only;
 *  - size is capped;
 *  - the object key is namespaced to the caller's identity, so one user cannot
 *    write into another's prefix.
 */
import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { z } from "zod";
import type { Claims } from "../lib/authz.js";
import { ValidationError } from "../lib/errors.js";

const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
const MAX_BYTES = 10 * 1024 * 1024; // 10 MB

export const UploadInputSchema = z.object({
  contentType: z.enum(ALLOWED_TYPES),
  sizeBytes: z.number().int().positive().max(MAX_BYTES),
});
export type UploadInput = z.infer<typeof UploadInputSchema>;

const EXT: Record<(typeof ALLOWED_TYPES)[number], string> = {
  "image/jpeg": "jpeg",
  "image/png": "png",
  "image/webp": "webp",
};

export interface PresignDeps {
  bucket: string;
  presign: (key: string, contentType: string) => Promise<string>;
  randomId?: () => string;
}

const s3 = new S3Client({});

function defaultPresign(bucket: string) {
  return (key: string, contentType: string): Promise<string> =>
    getSignedUrl(
      s3,
      new PutObjectCommand({ Bucket: bucket, Key: key, ContentType: contentType }),
      { expiresIn: 300 },
    );
}

export function makeDefaultDeps(): PresignDeps {
  const bucket = process.env.PHOTOS_BUCKET ?? "";
  return { bucket, presign: defaultPresign(bucket) };
}

export async function presignedUpload(
  raw: unknown,
  claims: Claims,
  deps: PresignDeps = makeDefaultDeps(),
): Promise<{ url: string; key: string }> {
  const parsed = UploadInputSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ValidationError(parsed.error.message);
  }
  const { contentType } = parsed.data;
  const id = (deps.randomId ?? (() => globalThis.crypto.randomUUID()))();
  const key = `uploads/${claims.sub}/${id}.${EXT[contentType]}`;
  const url = await deps.presign(key, contentType);
  return { url, key };
}
