import { GetCommand, PutCommand } from "@aws-sdk/lib-dynamodb";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  type BundleRef,
  type ClaimRunDeps,
  claimRun,
} from "../../src/handlers/claim-run.js";
import type { Claims } from "../../src/lib/authz.js";
import { type LocalDynamo, startLocalDynamo } from "../helpers/ddb-local.js";

let local: LocalDynamo;
let deps: ClaimRunDeps;

beforeAll(async () => {
  local = await startLocalDynamo();
  deps = { doc: local.doc, tableName: local.tableName };
});

afterAll(async () => {
  await local?.stop();
});

const runner: Claims = { sub: "vol1", groups: ["runner"] };

async function putBundle(
  bundleId: string,
  opts: { version?: number; claimedBy?: string } = {},
): Promise<void> {
  await local.doc.send(
    new PutCommand({
      TableName: local.tableName,
      Item: {
        pk: "POINT#p1",
        sk: `BUNDLE#${bundleId}`,
        pointId: "p1",
        bundleId,
        type: "adult-blanket",
        count: 2,
        condition: "good",
        version: opts.version ?? 0,
        claimStatus: opts.claimedBy ? "RESERVED" : "AVAILABLE",
        ...(opts.claimedBy ? { claimedBy: opts.claimedBy } : {}),
      },
    }),
  );
}

async function getBundle(bundleId: string) {
  const res = await local.doc.send(
    new GetCommand({
      TableName: local.tableName,
      Key: { pk: "POINT#p1", sk: `BUNDLE#${bundleId}` },
    }),
  );
  return res.Item;
}

describe("claimRun — transactional multi-bundle claim (HP0b)", () => {
  it("reserves every bundle atomically when all are available", async () => {
    await putBundle("a1");
    await putBundle("a2");
    const bundles: BundleRef[] = [
      { pointId: "p1", bundleId: "a1", expectedVersion: 0 },
      { pointId: "p1", bundleId: "a2", expectedVersion: 0 },
    ];
    const res = await claimRun("r-avail", "vol1", bundles, runner, deps);
    expect(res.ok).toBe(true);
    expect((await getBundle("a1"))?.claimStatus).toBe("RESERVED");
    expect((await getBundle("a2"))?.claimStatus).toBe("RESERVED");
    expect((await getBundle("a1"))?.version).toBe(1);
  });

  it("rolls the whole transaction back when any bundle is already taken", async () => {
    await putBundle("c1"); // available
    await putBundle("c2", { claimedBy: "someone-else" }); // taken
    const bundles: BundleRef[] = [
      { pointId: "p1", bundleId: "c1", expectedVersion: 0 },
      { pointId: "p1", bundleId: "c2", expectedVersion: 0 },
    ];
    const res = await claimRun("r-conflict", "vol1", bundles, runner, deps);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toBe("RUN_CONFLICT");
    // c1 must be untouched — nothing reserved.
    const c1 = await getBundle("c1");
    expect(c1?.claimStatus).toBe("AVAILABLE");
    expect(c1?.version).toBe(0);
    expect(c1?.claimedBy).toBeUndefined();
  });

  it("is idempotent: a retry with the same run+volunteer does not double-apply", async () => {
    await putBundle("i1");
    const bundles: BundleRef[] = [
      { pointId: "p1", bundleId: "i1", expectedVersion: 0 },
    ];
    const first = await claimRun("r-idem", "vol1", bundles, runner, deps);
    const retry = await claimRun("r-idem", "vol1", bundles, runner, deps);
    expect(first.ok).toBe(true);
    expect(retry.ok).toBe(true);
    // Version bumped exactly once despite two calls.
    expect((await getBundle("i1"))?.version).toBe(1);
  });
});
