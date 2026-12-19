import type { APIGatewayProxyHandlerV2WithJWTAuthorizer } from "aws-lambda";
import { errorToResponse, json, parseClaims, presignedUpload } from "@warmline/lambdas";

/** POST /presigned-upload — returns a short-lived PUT URL under the caller's prefix. */
export const handler: APIGatewayProxyHandlerV2WithJWTAuthorizer = async (event) => {
  try {
    const claims = parseClaims(
      event.requestContext.authorizer?.jwt?.claims as Record<string, unknown> | undefined,
    );
    const body = JSON.parse(event.body ?? "{}");
    const result = await presignedUpload(body, claims);
    return json(200, result);
  } catch (err) {
    return errorToResponse(err);
  }
};
