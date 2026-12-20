import { describe, expect, it } from "vitest";
import { buildDevClaims } from "../dev-auth.js";

describe("buildDevClaims (local harness auth boundary)", () => {
  it("maps dev identity headers to Cognito-shaped claims", () => {
    const claims = buildDevClaims({
      "x-warmline-sub": "dev-runner-1",
      "x-warmline-groups": "runner,organizer",
    });
    expect(claims.sub).toBe("dev-runner-1");
    expect(claims.groups).toEqual(["runner", "organizer"]);
  });

  it("takes the first value when a header arrives as an array", () => {
    const claims = buildDevClaims({
      "x-warmline-sub": ["dev-shelter-1", "ignored"],
      "x-warmline-groups": ["shelter"],
    });
    expect(claims.sub).toBe("dev-shelter-1");
    expect(claims.groups).toEqual(["shelter"]);
  });

  it("rejects a request with no identity header", () => {
    expect(() => buildDevClaims({})).toThrow();
  });
});
