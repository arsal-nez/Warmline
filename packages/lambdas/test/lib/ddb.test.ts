import { PutCommand, UpdateCommand } from "@aws-sdk/lib-dynamodb";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { assertGroup, assertOwns } from "../../src/lib/authz.js";
import { guardedWrite } from "../../src/lib/ddb.js";
import { AlreadyClaimedError, ForbiddenError } from "../../src/lib/errors.js";
import { type LocalDynamo, startLocalDynamo } from "../helpers/ddb-local.js";

let local: LocalDynamo;

beforeAll(async () => {
  local = await startLocalDynamo();
});

afterAll(async () => {
  await local?.stop();
});

describe("guardedWrite", () => {
  it("maps a failed conditional write to the supplied domain error", async () => {
    await local.doc.send(
      new PutCommand({
        TableName: local.tableName,
        Item: {
          pk: "POINT#p",
          sk: "BUNDLE#b",
          version: 0,
          claimStatus: "AVAILABLE",
        },
      }),
    );

    // Condition can never hold (version is 0, not 99).
    const attempt = () =>
      local.doc.send(
        new UpdateCommand({
          TableName: local.tableName,
          Key: { pk: "POINT#p", sk: "BUNDLE#b" },
          ConditionExpression: "#v = :v",
          UpdateExpression: "SET claimStatus = :s",
          ExpressionAttributeNames: { "#v": "version" },
          ExpressionAttributeValues: { ":v": 99, ":s": "RESERVED" },
        }),
      );

    await expect(
      guardedWrite(attempt, () => new AlreadyClaimedError("already claimed")),
    ).rejects.toBeInstanceOf(AlreadyClaimedError);
  });

  it("rethrows a non-conditional error unchanged", async () => {
    const boom = new Error("network down");
    await expect(
      guardedWrite(
        () => Promise.reject(boom),
        () => new AlreadyClaimedError("x"),
      ),
    ).rejects.toBe(boom);
  });
});

describe("authz", () => {
  it("assertGroup passes when the caller is in the group", () => {
    expect(() => assertGroup({ sub: "u1", groups: ["runner"] }, "runner")).not.toThrow();
  });

  it("assertGroup throws ForbiddenError when the group is absent", () => {
    expect(() => assertGroup({ sub: "u1", groups: ["shelter"] }, "runner")).toThrow(
      ForbiddenError,
    );
  });

  it("assertOwns throws ForbiddenError when the caller is not the owner", () => {
    expect(() => assertOwns({ sub: "u1", groups: [] }, "u2")).toThrow(ForbiddenError);
  });
});
