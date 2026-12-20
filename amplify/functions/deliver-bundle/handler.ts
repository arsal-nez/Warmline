import type { APIGatewayProxyHandlerV2WithJWTAuthorizer } from "aws-lambda";
import { deliverBundle, errorToResponse, json, parseClaims } from "@warmline/lambdas";

/** POST /deliver-bundle — the holding runner marks a reserved bundle delivered. */
export const handler: APIGatewayProxyHandlerV2WithJWTAuthorizer = async (event) => {
  try {
    const claims = parseClaims(
      event.requestContext.authorizer?.jwt?.claims as Record<string, unknown> | undefined,
    );
    const body = JSON.parse(event.body ?? "{}");
    const result = await deliverBundle(body, claims);
    return json(result.ok ? 200 : 409, result);
  } catch (err) {
    return errorToResponse(err);
  }
};
