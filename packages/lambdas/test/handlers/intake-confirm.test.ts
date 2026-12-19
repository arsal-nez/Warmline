import { QueryCommand } from "@aws-sdk/lib-dynamodb";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  type ConfirmDeps,
  confirmIntake,
  proposeIntake,
} from "../../src/handlers/intake-confirm.js";
import type { Claims } from "../../src/lib/authz.js";
import { ForbiddenError } from "../../src/lib/errors.js";
import { type LocalDynamo, startLocalDynamo } from "../helpers/ddb-local.js";

let local: LocalDynamo;
let deps: ConfirmDeps;
let seq = 0;

beforeAll(async () => {
  local = await startLocalDynamo();
  deps = {
    doc: local.doc,
    tableName: local.tableName,
    publish: async () => {},
    randomId: () => `bundle-${++seq}`,
  };
});

afterAll(async () => {
  await local?.stop();
});

const collector: Claims = { sub: "c-user", groups: ["collection"] };

describe("proposeIntake", () => {
  it("parses structured items from the model's JSON", async () => {
    const raw =
      'Here is what I see:\n```json\n[{"type":"adult-jacket","count":3,"condition":"good"},{"type":"socks","count":12,"condition":"new"}]\n```';
    const { items } = await proposeIntake(
      { photoKey: "uploads/u/x.jpeg" },
      { invoke: async () => raw },
    );
    expect(items).toHaveLength(2);
    expect(items[0]).toEqual({ type: "adult-jacket", count: 3, condition: "good" });
  });

  it("returns a safe empty proposal on malformed model output", async () => {
    const { items } = await proposeIntake(
      { photoKey: "uploads/u/x.jpeg" },
      { invoke: async () => "I'm not sure, maybe some jackets?" },
    );
    expect(items).toEqual([]);
  });

  it("drops items with invalid type or non-positive count", async () => {
    const raw =
      '[{"type":"adult-jacket","count":2,"condition":"good"},{"type":"spaceship","count":1,"condition":"new"},{"type":"socks","count":0,"condition":"new"}]';
    const { items } = await proposeIntake(
      { photoKey: "k" },
      { invoke: async () => raw },
    );
    expect(items).toEqual([
      { type: "adult-jacket", count: 2, condition: "good" },
    ]);
  });
});

describe("confirmIntake", () => {
  it("writes exactly the confirmed items as AVAILABLE bundles", async () => {
    const { bundles } = await confirmIntake(
      {
        pointId: "p1",
        items: [
          { type: "adult-jacket", count: 3, condition: "good" },
          { type: "hat", count: 5, condition: "new" },
        ],
      },
      collector,
      deps,
    );
    expect(bundles).toHaveLength(2);
    expect(bundles.every((b) => b.claimStatus === "AVAILABLE" && b.version === 0)).toBe(true);

    const res = await local.doc.send(
      new QueryCommand({
        TableName: local.tableName,
        KeyConditionExpression: "pk = :pk AND begins_with(sk, :sk)",
        ExpressionAttributeValues: { ":pk": "POINT#p1", ":sk": "BUNDLE#" },
      }),
    );
    expect(res.Items).toHaveLength(2);
  });

  it("forbids a non-collection caller", async () => {
    await expect(
      confirmIntake(
        { pointId: "p2", items: [{ type: "hat", count: 1, condition: "new" }] },
        { sub: "x", groups: ["runner"] },
        deps,
      ),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("writes nothing when there are no confirmed items", async () => {
    const { bundles } = await confirmIntake(
      { pointId: "p3", items: [] },
      collector,
      deps,
    );
    expect(bundles).toEqual([]);
  });
});
