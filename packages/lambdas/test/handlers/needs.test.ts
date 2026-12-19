import { GetCommand } from "@aws-sdk/lib-dynamodb";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { type NeedsDeps, postNeed } from "../../src/handlers/post-need.js";
import { updateNeed } from "../../src/handlers/update-need.js";
import type { Claims } from "../../src/lib/authz.js";
import { ForbiddenError, StaleVersionError } from "../../src/lib/errors.js";
import { type LocalDynamo, startLocalDynamo } from "../helpers/ddb-local.js";

let local: LocalDynamo;
let deps: NeedsDeps;
let seq = 0;

beforeAll(async () => {
  local = await startLocalDynamo();
  deps = {
    doc: local.doc,
    tableName: local.tableName,
    publish: async () => {},
    randomId: () => `need-${++seq}`,
  };
});

afterAll(async () => {
  await local?.stop();
});

const shelter: Claims = { sub: "s-user", groups: ["shelter"] };

async function getNeed(shelterId: string, needId: string) {
  const res = await local.doc.send(
    new GetCommand({
      TableName: local.tableName,
      Key: { pk: `SHELTER#${shelterId}`, sk: `NEED#${needId}` },
    }),
  );
  return res.Item;
}

describe("needs", () => {
  it("posts a need as OPEN at version 0", async () => {
    const { need } = await postNeed(
      { shelterId: "sh1", type: "kids-blanket", qty: 10, urgency: "high" },
      shelter,
      deps,
    );
    expect(need.status).toBe("OPEN");
    expect(need.version).toBe(0);
    expect((await getNeed("sh1", need.needId))?.qty).toBe(10);
  });

  it("updates a need with the matching version and bumps it", async () => {
    const { need } = await postNeed(
      { shelterId: "sh2", type: "socks", qty: 5, urgency: "low" },
      shelter,
      deps,
    );
    const { need: updated } = await updateNeed(
      { shelterId: "sh2", needId: need.needId, expectedVersion: 0, qty: 8 },
      shelter,
      deps,
    );
    expect(updated.version).toBe(1);
    expect(updated.qty).toBe(8);
  });

  it("rejects an update with a stale version", async () => {
    const { need } = await postNeed(
      { shelterId: "sh3", type: "gloves", qty: 3, urgency: "medium" },
      shelter,
      deps,
    );
    await updateNeed(
      { shelterId: "sh3", needId: need.needId, expectedVersion: 0, qty: 4 },
      shelter,
      deps,
    );
    // version is now 1; retry with 0 must fail.
    await expect(
      updateNeed(
        { shelterId: "sh3", needId: need.needId, expectedVersion: 0, qty: 9 },
        shelter,
        deps,
      ),
    ).rejects.toBeInstanceOf(StaleVersionError);
  });

  it("forbids a non-shelter caller from posting", async () => {
    await expect(
      postNeed(
        { shelterId: "sh9", type: "hat", qty: 1, urgency: "low" },
        { sub: "x", groups: ["runner"] },
        deps,
      ),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });
});
