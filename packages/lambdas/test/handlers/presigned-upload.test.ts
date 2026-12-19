import { describe, expect, it, vi } from "vitest";
import {
  type PresignDeps,
  presignedUpload,
} from "../../src/handlers/presigned-upload.js";
import type { Claims } from "../../src/lib/authz.js";
import { ValidationError } from "../../src/lib/errors.js";

const caller: Claims = { sub: "user-123", groups: ["collection"] };

function deps(): PresignDeps {
  return {
    bucket: "photos-bucket",
    presign: vi.fn(async (key: string) => `https://s3.example/${key}?sig=abc`),
    randomId: () => "fixed-id",
  };
}

describe("presignedUpload", () => {
  it("namespaces the object key under the caller's sub", async () => {
    const res = await presignedUpload(
      { contentType: "image/jpeg", sizeBytes: 1000 },
      caller,
      deps(),
    );
    expect(res.key).toBe("uploads/user-123/fixed-id.jpeg");
    expect(res.url).toContain("uploads/user-123/fixed-id.jpeg");
  });

  it("rejects a non-image content type", async () => {
    await expect(
      presignedUpload(
        { contentType: "application/pdf", sizeBytes: 1000 },
        caller,
        deps(),
      ),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it("rejects an oversize upload", async () => {
    await expect(
      presignedUpload(
        { contentType: "image/png", sizeBytes: 50 * 1024 * 1024 },
        caller,
        deps(),
      ),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it("does not call the presigner when validation fails", async () => {
    const d = deps();
    await presignedUpload(
      { contentType: "text/plain", sizeBytes: 10 },
      caller,
      d,
    ).catch(() => {});
    expect(d.presign).not.toHaveBeenCalled();
  });
});
