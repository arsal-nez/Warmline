/**
 * The four Warmline roles, as Cognito groups. One source of truth shared by the
 * Amplify auth config, the Lambda authz checks, and the web role router.
 */
export const ROLES = ["collection", "shelter", "runner", "organizer"] as const;
export type Role = (typeof ROLES)[number];

export function isRole(value: string): value is Role {
  return (ROLES as readonly string[]).includes(value);
}

/**
 * Pick the role view for a set of Cognito groups. Returns the single known role
 * if exactly one is present; otherwise null (the UI shows a role picker).
 */
export function resolveRole(groups: readonly string[]): Role | null {
  const known = groups.filter(isRole);
  return known.length === 1 ? (known[0] as Role) : null;
}
