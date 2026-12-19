import { describe, expect, it } from "vitest";
import { WARMLINE } from "../src/index.js";

describe("shared package wiring", () => {
  it("exports the package marker", () => {
    expect(WARMLINE).toBe("warmline");
  });
});
