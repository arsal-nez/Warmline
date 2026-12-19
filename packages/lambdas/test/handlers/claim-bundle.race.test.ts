import { GetCommand, PutCommand } from "@aws-sdk/lib-dynamodb";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  type ClaimBundleDeps,
  type ClaimInput,
  claimBundle,
} from "../../src/handlers/claim-bundle.js";
import type { Claims } from "../../src/lib/authz.js";
import { ForbiddenError } from "../../src/lib/errors.js";
import { type LocalDynamo, startLocalDynamo } from "../helpers/ddb-local.js";

let local: LocalDynamo;
let deps: ClaimBundleDeps;
const published: { channel: string; type: string }[] = [];

beforeAll(async () => {
  local = await startLocalDynamo();
  deps = {
    doc: local.doc,
    tableName: local.tableName,
    publish: async (channel, ev) => {
      published.push({ channel, type: ev.type });
    },
  };
});

afterAll(async () => {
  await local?.stop();
});

async function seedBundle(version = 0): Promise<void> {
  await local.doc.send(
    new PutCommand({
      TableName: local.tableName,
      Item: {
        pk: "POINT#p1",
        sk: "BUNDLE#b1",
        pointId: "p1",
        bundleId: "b1",
        type: "adult-jacket",
        count: 3,
        condition: "good",
        version,
        claimStatus: "AVAILABLE",
      },
    }),
  );
}

const runner: Claims = { sub: "vol1", groups: ["runner"] };
const input: ClaimInput = {
  pointId: "p1",
  bundleId: "b1",
  runId: "r1",
  volunteerId: "vol1",
  expectedVersion: 0,
};

beforeEach(() => {
  published.length = 0;
});

describe("claimBundle — HP0 double-claim race", () => {
  it("lets exactly one of many concurrent claims win", async () => {
    await seedBundle(0);
    const N = 20;
    const results = await Promise.all(
      Array.from({ length: N }, () => claimBundle(input, runner, deps)),
    );
    const wins = results.filter((r) => r.ok);
    const losses = results.filter((r) => !r.ok);

    expect(wins).toHaveLength(1);
    expect(losses).toHaveLength(N - 1);
    expect(losses.every((r) => !r.ok && r.reason === "ALREADY_CLAIMED")).toBe(true);

    const after = await local.doc.send(
      new GetCommand({
        TableName: local.tableName,
        Key: { pk: "POINT#p1", sk: "BUNDLE#b1" },
      }),
    );
    expect(after.Item?.version).toBe(1); // incremented exactly once
    expect(after.Item?.claimStatus).toBe("RESERVED");
    expect(after.Item?.claimedBy).toBe("vol1");
  });

  it("rejects a claim whose expected version is stale", async () => {
    await seedBundle(5);
    const res = await claimBundle({ ...input, expectedVersion: 0 }, runner, deps);
    expect(res.ok).toBe(false);
  });

  it("publishes BUNDLE_CLAIMED on the point channel when a claim wins", async () => {
    await seedBundle(0);
    const res = await claimBundle(input, runner, deps);
    expect(res.ok).toBe(true);
    expect(published).toContainEqual({ channel: "point/p1", type: "BUNDLE_CLAIMED" });
  });

  it("forbids a caller who is not a runner", async () => {
    await seedBundle(0);
    await expect(
      claimBundle(input, { sub: "vol1", groups: ["shelter"] }, deps),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });
});
