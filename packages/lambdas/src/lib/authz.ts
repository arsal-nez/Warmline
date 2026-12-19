/**
 * Authorization from Cognito claims. Every mutating handler checks the caller's
 * group and, where relevant, that they own the entity they are mutating.
 */
import type { Role } from "@warmline/shared";
import { ForbiddenError } from "./errors.js";

export interface Claims {
  /** Cognito `sub` — the stable user id. */
  sub: string;
  /** Groups the user belongs to (from `cognito:groups`). */
  groups: string[];
  username?: string;
}

export type { Role } from "@warmline/shared";
export { ROLES } from "@warmline/shared";

/**
 * Parse claims from an API Gateway / AppSync authorizer claims object. The
 * groups claim arrives as an array or a comma/space-separated string depending
 * on the integration, so normalize both.
 */
export function parseClaims(raw: Record<string, unknown> | undefined): Claims {
  if (!raw || typeof raw.sub !== "string" || raw.sub.length === 0) {
    throw new ForbiddenError("missing authenticated identity");
  }
  const rawGroups = raw["cognito:groups"] ?? raw.groups;
  let groups: string[] = [];
  if (Array.isArray(rawGroups)) {
    groups = rawGroups.map(String);
  } else if (typeof rawGroups === "string") {
    groups = rawGroups
      .replace(/^\[|\]$/g, "")
      .split(/[,\s]+/)
      .filter(Boolean);
  }
  return {
    sub: raw.sub,
    groups,
    username: typeof raw.username === "string" ? raw.username : undefined,
  };
}

/** Throw unless the caller is in the given group. */
export function assertGroup(claims: Claims, group: Role | string): void {
  if (!claims.groups.includes(group)) {
    throw new ForbiddenError(`requires group '${group}'`);
  }
}

/** Throw unless the caller is in at least one of the given groups. */
export function assertAnyGroup(claims: Claims, groups: readonly string[]): void {
  if (!groups.some((g) => claims.groups.includes(g))) {
    throw new ForbiddenError(`requires one of groups: ${groups.join(", ")}`);
  }
}

/**
 * Throw unless the caller owns the resource. Organizers may override ownership
 * checks (they coordinate the whole operation), so they pass regardless.
 */
export function assertOwns(claims: Claims, ownerId: string): void {
  if (claims.sub === ownerId) return;
  if (claims.groups.includes("organizer")) return;
  throw new ForbiddenError("not the owner of this resource");
}
