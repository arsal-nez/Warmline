import type { APIGatewayProxyHandlerV2WithJWTAuthorizer } from "aws-lambda";
import { claimBundle, errorToResponse, json, parseClaims } from "@warmline/lambdas";

/**
 * POST /claim-bundle — authenticated runner claims a single bundle.
 * The guard (conditional write) lives in claimBundle; here we only adapt the
 * HTTP envelope and map domain errors to status codes.
 */
export const handler: APIGatewayProxyHandlerV2WithJWTAuthorizer = async (event) => {
  try {
    const claims = parseClaims(
      event.requestContext.authorizer?.jwt?.claims as Record<string, unknown> | undefined,
    );
    const body = JSON.parse(event.body ?? "{}");
    const result = await claimBundle(body, claims);
    return json(result.ok ? 200 : 409, result);
  } catch (err) {
    return errorToResponse(err);
  }
};
