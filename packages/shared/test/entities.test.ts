import { describe, expect, it } from "vitest";
import {
  BundleSchema,
  type ItemType,
  NeedSchema,
  type Urgency,
} from "../src/entities.js";

describe("entity schemas", () => {
  it("accepts a well-formed bundle", () => {
    const bundle = {
      pointId: "p1",
      bundleId: "b2",
      type: "adult-jacket" satisfies ItemType,
      count: 4,
      condition: "good",
      version: 0,
      claimStatus: "AVAILABLE",
    };
    expect(BundleSchema.parse(bundle)).toMatchObject({ count: 4, version: 0 });
  });

  it("rejects a bundle with a non-positive count", () => {
    const bad = {
      pointId: "p1",
      bundleId: "b2",
      type: "adult-jacket",
      count: 0,
      condition: "good",
      version: 0,
      claimStatus: "AVAILABLE",
    };
    expect(() => BundleSchema.parse(bad)).toThrow();
  });

  it("rejects an unknown item type", () => {
    const bad = {
      pointId: "p1",
      bundleId: "b2",
      type: "spaceship",
      count: 1,
      condition: "good",
      version: 0,
      claimStatus: "AVAILABLE",
    };
    expect(() => BundleSchema.parse(bad)).toThrow();
  });

  it("accepts a need with a valid urgency", () => {
    const need = {
      shelterId: "s1",
      needId: "n3",
      type: "kids-blanket" satisfies ItemType,
      qty: 10,
      urgency: "critical" satisfies Urgency,
      version: 0,
      status: "OPEN",
    };
    expect(NeedSchema.parse(need)).toMatchObject({ qty: 10, urgency: "critical" });
  });

  it("rejects a need with an unknown urgency", () => {
    const bad = {
      shelterId: "s1",
      needId: "n3",
      type: "kids-blanket",
      qty: 10,
      urgency: "whenever",
      version: 0,
      status: "OPEN",
    };
    expect(() => NeedSchema.parse(bad)).toThrow();
  });
});
