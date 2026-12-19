import type { APIGatewayProxyHandlerV2WithJWTAuthorizer } from "aws-lambda";
import { claimRun, errorToResponse, json, parseClaims } from "@warmline/lambdas";

/**
 * POST /claim-run — authenticated runner claims several bundles atomically.
 * Body: { runId, volunteerId, bundles: [{ pointId, bundleId, expectedVersion }] }.
 */
export const handler: APIGatewayProxyHandlerV2WithJWTAuthorizer = async (event) => {
  try {
    const claims = parseClaims(
      event.requestContext.authorizer?.jwt?.claims as Record<string, unknown> | undefined,
    );
    const body = JSON.parse(event.body ?? "{}") as {
      runId: string;
      volunteerId: string;
      bundles: { pointId: string; bundleId: string; expectedVersion: number }[];
    };
    const result = await claimRun(body.runId, body.volunteerId, body.bundles, claims);
    return json(result.ok ? 200 : 409, result);
  } catch (err) {
    return errorToResponse(err);
  }
};
