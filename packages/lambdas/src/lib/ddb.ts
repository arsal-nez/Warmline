/**
 * DynamoDB access. The document client reads its configuration from the
 * environment in Lambda; tests inject a client pointed at DynamoDB Local.
 *
 * `guardedWrite` is the one place a conditional/transactional failure is turned
 * into a typed domain outcome, so no handler ever swallows a
 * ConditionalCheckFailedException as if it succeeded.
 */
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";
import type { DomainError } from "./errors.js";

export const TABLE = process.env.TABLE ?? "";

/**
 * Build a document client. With `DDB_ENDPOINT` set (local dev / tests) it points
 * at that endpoint with throwaway credentials; otherwise it uses the Lambda
 * execution role and region from the environment.
 */
export function makeDoc(endpoint = process.env.DDB_ENDPOINT): DynamoDBDocumentClient {
  const base = endpoint
    ? new DynamoDBClient({
        endpoint,
        region: process.env.AWS_REGION ?? "us-east-1",
        credentials: { accessKeyId: "local", secretAccessKey: "local" },
      })
    : new DynamoDBClient({});
  return DynamoDBDocumentClient.from(base, {
    marshallOptions: { removeUndefinedValues: true },
  });
}

/** The process-wide document client used by handlers in production. */
export const doc: DynamoDBDocumentClient = makeDoc();

export function isConditionalCheckFailed(err: unknown): boolean {
  return (
    !!err &&
    typeof err === "object" &&
    "name" in err &&
    (err as { name?: unknown }).name === "ConditionalCheckFailedException"
  );
}

export function isTransactionCanceled(err: unknown): boolean {
  return (
    !!err &&
    typeof err === "object" &&
    "name" in err &&
    (err as { name?: unknown }).name === "TransactionCanceledException"
  );
}

/**
 * Run a conditional write. If it fails its condition, throw the domain error
 * built by `onConflict`; any other error propagates unchanged.
 */
export async function guardedWrite<T>(
  write: () => Promise<T>,
  onConflict: () => DomainError,
): Promise<T> {
  try {
    return await write();
  } catch (err) {
    if (isConditionalCheckFailed(err)) {
      throw onConflict();
    }
    throw err;
  }
}
