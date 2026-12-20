import type { APIGatewayProxyHandlerV2WithJWTAuthorizer } from "aws-lambda";
import { errorToResponse, json, parseClaims, proposeFromText } from "@warmline/lambdas";

/**
 * POST /propose-intake — Bedrock (Nova) proposes counted items from a free-text
 * donation description; falls back to a local parser if the model is unavailable.
 * Suggestion only — the volunteer confirms via /confirm-intake.
 */
export const handler: APIGatewayProxyHandlerV2WithJWTAuthorizer = async (event) => {
  try {
    const claims = parseClaims(
      event.requestContext.authorizer?.jwt?.claims as Record<string, unknown> | undefined,
    );
    const body = JSON.parse(event.body ?? "{}");
    return json(200, await proposeFromText(body, claims));
  } catch (err) {
    return errorToResponse(err);
  }
};
