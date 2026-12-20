import type { LiveEvent } from "@warmline/shared";
import { describe, expect, test } from "vitest";
import { toAuditLine } from "../audit.js";

const at = "2026-12-20T10:00:00.000Z";
const ev = (type: LiveEvent["type"], payload: unknown): LiveEvent => ({ type, payload, at });

describe("toAuditLine", () => {
  test("a claim reads as a reservation with the runner", () => {
    const line = toAuditLine(
      ev("BUNDLE_CLAIMED", {
        pointId: "p",
        bundleId: "b",
        type: "adult-blanket",
        count: 6,
        condition: "new",
        version: 1,
        claimStatus: "RESERVED",
        claimedBy: "run-X",
      }),
    );
    expect(line).toEqual({ kind: "claim", text: "Reserved 6× adult-blanket by run-X" });
  });

  test("a delivered bundle update reads as a delivery", () => {
    const line = toAuditLine(
      ev("BUNDLE_UPDATED", {
        pointId: "p",
        bundleId: "b",
        type: "adult-blanket",
        count: 6,
        condition: "new",
        version: 2,
        claimStatus: "DELIVERED",
        claimedBy: "run-X",
      }),
    );
    expect(line).toEqual({ kind: "deliver", text: "Delivered 6× adult-blanket" });
  });

  test("intake summarizes the bundles added", () => {
    const line = toAuditLine(
      ev("BUNDLE_ADDED", {
        pointId: "p",
        bundles: [
          { type: "adult-jacket", count: 4 },
          { type: "kids-blanket", count: 2 },
        ],
      }),
    );
    expect(line).toEqual({
      kind: "intake",
      text: "Logged 2 bundles: 4× adult-jacket, 2× kids-blanket",
    });
  });

  test("a posted need reads with its urgency", () => {
    const line = toAuditLine(
      ev("NEED_POSTED", { shelterId: "s", needId: "n", type: "gloves", qty: 10, urgency: "high" }),
    );
    expect(line).toEqual({ kind: "need", text: "Need posted: 10× gloves (high)" });
  });

  test("ignores snapshot/other events", () => {
    expect(toAuditLine(ev("BUNDLE_ADDED", { pointId: "p", bundles: [] }))).toBeNull();
    expect(toAuditLine(ev("RECONCILED", {}))).toBeNull();
  });
});
