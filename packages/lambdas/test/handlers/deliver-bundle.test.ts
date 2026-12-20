import { PutCommand } from "@aws-sdk/lib-dynamodb";
import { type Bundle, bundleKey } from "@warmline/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  type DeliverBundleDeps,
  deliverBundle,
} from "../../src/handlers/deliver-bundle.js";
import type { Claims } from "../../src/lib/authz.js";
import { ForbiddenError } from "../../src/lib/errors.js";
import { type LocalDynamo, startLocalDynamo } from "../helpers/ddb-local.js";

let local: LocalDynamo;
let deps: DeliverBundleDeps;

beforeAll(async () => {
  local = await startLocalDynamo();
  deps = { doc: local.doc, tableName: local.tableName, publish: async () => {} };
});

afterAll(async () => {
  await local?.stop();
});

const runnerA: Claims = { sub: "runnerA", groups: ["runner"] };
const runnerB: Claims = { sub: "runnerB", groups: ["runner"] };

/** Seed a bundle in a chosen state (defaults: RESERVED by runnerA at version 0). */
async function seedBundle(overrides: Partial<Bundle> & { bundleId: string }): Promise<void> {
  const bundle: Bundle = {
    pointId: "p1",
    type: "adult-jacket",
    count: 2,
    condition: "good",
    version: 0,
    claimStatus: "RESERVED",
    claimedBy: "runnerA",
    claimRun: "run1",
    updatedAt: new Date().toISOString(),
    ...overrides,
  };
  await local.doc.send(
    new PutCommand({
      TableName: local.tableName,
      Item: { ...bundleKey(bundle.pointId, bundle.bundleId), ...bundle },
    }),
  );
}

describe("deliverBundle", () => {
  it("delivers a bundle the runner holds, bumping the version", async () => {
    await seedBundle({ bundleId: "d1" });
    const res = await deliverBundle(
      { pointId: "p1", bundleId: "d1", volunteerId: "runnerA", expectedVersion: 0 },
      runnerA,
      deps,
    );
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.bundle.claimStatus).toBe("DELIVERED");
      expect(res.bundle.version).toBe(1);
    }
  });

  it("refuses to deliver a bundle held by another runner", async () => {
    await seedBundle({ bundleId: "d2", claimedBy: "runnerA" });
    const res = await deliverBundle(
      { pointId: "p1", bundleId: "d2", volunteerId: "runnerB", expectedVersion: 0 },
      runnerB,
      deps,
    );
    expect(res).toEqual({ ok: false, reason: "NOT_DELIVERABLE" });
  });

  it("refuses a stale version", async () => {
    await seedBundle({ bundleId: "d3", version: 2 });
    const res = await deliverBundle(
      { pointId: "p1", bundleId: "d3", volunteerId: "runnerA", expectedVersion: 0 },
      runnerA,
      deps,
    );
    expect(res).toEqual({ ok: false, reason: "NOT_DELIVERABLE" });
  });

  it("refuses an unclaimed (AVAILABLE) bundle", async () => {
    await seedBundle({ bundleId: "d4", claimStatus: "AVAILABLE", claimedBy: undefined });
    const res = await deliverBundle(
      { pointId: "p1", bundleId: "d4", volunteerId: "runnerA", expectedVersion: 0 },
      runnerA,
      deps,
    );
    expect(res).toEqual({ ok: false, reason: "NOT_DELIVERABLE" });
  });

  it("forbids a non-runner caller", async () => {
    await seedBundle({ bundleId: "d5" });
    await expect(
      deliverBundle(
        { pointId: "p1", bundleId: "d5", volunteerId: "runnerA", expectedVersion: 0 },
        { sub: "x", groups: ["shelter"] },
        deps,
      ),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });
});
