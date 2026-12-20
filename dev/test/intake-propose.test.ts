import { describe, expect, test } from "vitest";
import { parseDonationText, proposeIntakeText } from "../intake-propose.js";

describe("parseDonationText (local fallback)", () => {
  test("parses count, item type, and condition from plain words", () => {
    const items = parseDonationText("4 adult jackets good, 2 kids blankets new");
    expect(items).toEqual([
      { type: "adult-jacket", count: 4, condition: "good" },
      { type: "kids-blanket", count: 2, condition: "new" },
    ]);
  });

  test("skips segments with no recognizable item type", () => {
    const items = parseDonationText("some random text, 3 sleeping bags worn");
    expect(items).toEqual([{ type: "sleeping-bag", count: 3, condition: "worn" }]);
  });

  test("defaults count to 1 and condition to good", () => {
    const items = parseDonationText("a donated adult blanket");
    expect(items).toEqual([{ type: "adult-blanket", count: 1, condition: "good" }]);
  });
});

describe("proposeIntakeText (Bedrock with local fallback)", () => {
  test("falls back to the local parser when no Bedrock invoke is given", async () => {
    const res = await proposeIntakeText("5 socks new");
    expect(res.source).toBe("local");
    expect(res.items).toEqual([{ type: "socks", count: 5, condition: "new" }]);
  });

  test("uses Bedrock when the invoke returns valid items", async () => {
    const res = await proposeIntakeText("whatever", {
      invokeBedrock: async () =>
        '[{"type":"adult-jacket","count":5,"condition":"new"}]',
    });
    expect(res.source).toBe("bedrock");
    expect(res.items).toEqual([{ type: "adult-jacket", count: 5, condition: "new" }]);
  });

  test("falls back to local when the Bedrock invoke throws", async () => {
    const res = await proposeIntakeText("2 gloves worn", {
      invokeBedrock: async () => {
        throw new Error("Operation not allowed");
      },
    });
    expect(res.source).toBe("local");
    expect(res.items).toEqual([{ type: "gloves", count: 2, condition: "worn" }]);
  });
});
