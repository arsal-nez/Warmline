import { describe, expect, it } from "vitest";
import { isRole, resolveRole } from "../src/roles.js";

describe("resolveRole", () => {
  it("returns the single known role present", () => {
    expect(resolveRole(["runner"])).toBe("runner");
  });

  it("returns null when no known role is present", () => {
    expect(resolveRole(["admin"])).toBeNull();
  });

  it("returns null when several known roles are present", () => {
    expect(resolveRole(["runner", "shelter"])).toBeNull();
  });

  it("ignores unknown groups alongside one known role", () => {
    expect(resolveRole(["staff", "organizer"])).toBe("organizer");
  });
});

describe("isRole", () => {
  it("recognizes known roles", () => {
    expect(isRole("collection")).toBe(true);
    expect(isRole("nope")).toBe(false);
  });
});
