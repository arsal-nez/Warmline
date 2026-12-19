import { ROLES, type Role } from "@warmline/shared";

interface RolePickerProps {
  /** Called when the user (in dev) picks a role to preview. */
  onPick?: (role: Role) => void;
}

const LABELS: Record<Role, string> = {
  collection: "Collection point",
  shelter: "Shelter",
  runner: "Runner",
  organizer: "Organizer",
};

/**
 * Shown when a signed-in user belongs to zero or several role groups, so we
 * cannot pick a view for them. In dev mode it doubles as a role switcher.
 */
export function RolePicker({ onPick }: RolePickerProps) {
  return (
    <section aria-labelledby="role-picker-title">
      <h1 id="role-picker-title">Choose your role</h1>
      <p className="muted">Your account isn't assigned to a single role yet.</p>
      <ul className="role-list">
        {ROLES.map((role) => (
          <li key={role}>
            <button type="button" onClick={() => onPick?.(role)}>
              {LABELS[role]}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
