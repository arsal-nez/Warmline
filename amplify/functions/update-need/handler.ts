import type { APIGatewayProxyHandlerV2WithJWTAuthorizer } from "aws-lambda";
import { errorToResponse, json, parseClaims, updateNeed } from "@warmline/lambdas";

/** POST /update-need — version-guarded update to a need (qty/urgency/status). */
export const handler: APIGatewayProxyHandlerV2WithJWTAuthorizer = async (event) => {
  try {
    const claims = parseClaims(
      event.requestContext.authorizer?.jwt?.claims as Record<string, unknown> | undefined,
    );
    const body = JSON.parse(event.body ?? "{}");
    return json(200, await updateNeed(body, claims));
  } catch (err) {
    return errorToResponse(err);
  }
};
