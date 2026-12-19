import { describe, expect, it } from "vitest";
import {
  bundleKey,
  ledgerKey,
  needKey,
  pointKey,
  resvKey,
  runKey,
  shelterKey,
} from "../src/keys.js";

describe("key schema", () => {
  it("builds a collection-point meta key", () => {
    expect(pointKey("p1")).toEqual({ pk: "POINT#p1", sk: "META" });
  });

  it("builds an inventory-bundle key under its point", () => {
    expect(bundleKey("p1", "b2")).toEqual({ pk: "POINT#p1", sk: "BUNDLE#b2" });
  });

  it("builds a shelter meta key", () => {
    expect(shelterKey("s1")).toEqual({ pk: "SHELTER#s1", sk: "META" });
  });

  it("builds a need key under its shelter", () => {
    expect(needKey("s1", "n3")).toEqual({ pk: "SHELTER#s1", sk: "NEED#n3" });
  });

  it("builds a run meta key", () => {
    expect(runKey("r1")).toEqual({ pk: "RUN#r1", sk: "META" });
  });

  it("builds a reservation key under its run, addressed by bundle", () => {
    expect(resvKey("r1", "b2")).toEqual({ pk: "RUN#r1", sk: "RESV#b2" });
  });

  it("builds a ledger-event key partitioned by date and sorted by ts#id", () => {
    expect(ledgerKey("2026-12-20", 1734652800000, "evt9")).toEqual({
      pk: "LEDGER#2026-12-20",
      sk: "EVT#1734652800000#evt9",
    });
  });
});
