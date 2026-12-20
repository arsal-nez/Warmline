import type { APIGatewayProxyHandlerV2WithJWTAuthorizer } from "aws-lambda";
import { errorToResponse, json, parseClaims, postNeed } from "@warmline/lambdas";

/** POST /post-need — a shelter (or organizer) posts a need; the guard writes it. */
export const handler: APIGatewayProxyHandlerV2WithJWTAuthorizer = async (event) => {
  try {
    const claims = parseClaims(
      event.requestContext.authorizer?.jwt?.claims as Record<string, unknown> | undefined,
    );
    const body = JSON.parse(event.body ?? "{}");
    return json(200, await postNeed(body, claims));
  } catch (err) {
    return errorToResponse(err);
  }
};
