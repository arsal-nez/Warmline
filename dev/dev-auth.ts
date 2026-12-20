/**
 * Local-harness auth boundary. There is no Cognito in local dev, so the browser
 * sends its chosen identity in `x-warmline-sub` / `x-warmline-groups` headers and
 * this maps them onto the same Cognito-shaped claims the real authorizer would
 * produce. parseClaims (the production parser) still enforces that an identity is
 * present, so an unauthenticated request is rejected exactly as in production.
 *
 * This file is DEV ONLY — it is never bundled into a deployed Lambda.
 */
import { type Claims, parseClaims } from "@warmline/lambdas";

type HeaderValue = string | string[] | undefined;

function first(value: HeaderValue): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** Build Cognito-shaped claims from the local dev identity headers. */
export function buildDevClaims(headers: Record<string, HeaderValue>): Claims {
  return parseClaims({
    sub: first(headers["x-warmline-sub"]),
    groups: first(headers["x-warmline-groups"]),
  });
}
