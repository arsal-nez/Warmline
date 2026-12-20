import type { APIGatewayProxyHandlerV2WithJWTAuthorizer } from "aws-lambda";
import { confirmIntake, errorToResponse, json, parseClaims } from "@warmline/lambdas";

/** POST /confirm-intake — collection/organizer confirms counted items into stock. */
export const handler: APIGatewayProxyHandlerV2WithJWTAuthorizer = async (event) => {
  try {
    const claims = parseClaims(
      event.requestContext.authorizer?.jwt?.claims as Record<string, unknown> | undefined,
    );
    const body = JSON.parse(event.body ?? "{}");
    const { bundles } = await confirmIntake(body, claims);
    return json(200, { bundles, bundle: bundles[0] });
  } catch (err) {
    return errorToResponse(err);
  }
};
