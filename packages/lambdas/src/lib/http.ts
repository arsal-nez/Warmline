/**
 * HTTP adapter helpers shared by the Amplify function entrypoints. One place
 * maps typed domain errors to status codes, so no handler leaks a 500 for a
 * forbidden caller or bad input.
 */
import type { APIGatewayProxyStructuredResultV2 } from "aws-lambda";
import { ForbiddenError, NotFoundError, ValidationError } from "./errors.js";

const JSON_HEADERS = { "content-type": "application/json" } as const;

export function json(
  statusCode: number,
  body: unknown,
): APIGatewayProxyStructuredResultV2 {
  return { statusCode, headers: JSON_HEADERS, body: JSON.stringify(body) };
}

export function errorToResponse(err: unknown): APIGatewayProxyStructuredResultV2 {
  const name = err instanceof Error ? err.name : "Error";
  let statusCode = 500;
  if (err instanceof ForbiddenError) statusCode = 403;
  else if (err instanceof ValidationError) statusCode = 400;
  else if (err instanceof NotFoundError) statusCode = 404;
  return json(statusCode, { ok: false, error: name });
}
