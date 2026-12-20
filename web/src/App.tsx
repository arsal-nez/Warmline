import { type Role, resolveRole } from "@warmline/shared";
import { useState } from "react";
import { RoleView } from "./RoleView.js";
import { useAuth } from "./auth.js";
import { SignIn } from "./components/SignIn.js";
import { setDevRole as persistDevIdentity } from "./local.js";

export function App() {
  const { session, loading, configured, signOut } = useAuth();
  const [devRole, setDevRole] = useState<Role | null>(null);

  // In dev/local mode, picking a role also sets this tab's dev identity so
  // guarded calls carry a volunteer id (and two tabs get distinct ids).
  const pickRole = (role: Role) => {
    persistDevIdentity(role);
    setDevRole(role);
  };

  if (loading) {
    return (
      <main className="app">
        <p className="muted">Loading…</p>
      </main>
    );
  }

  // Local dev preview (no backend): let the user try any role.
  if (!configured) {
    return (
      <main className="app">
        <Header email="dev preview" />
        <RoleView role={devRole} onPickRole={pickRole} />
      </main>
    );
  }

  if (!session) {
    return (
      <main className="app">
        <SignIn />
      </main>
    );
  }

  return (
    <main className="app">
      <Header email={session.email} onSignOut={signOut} />
      <RoleView role={resolveRole(session.groups)} />
    </main>
  );
}

function Header({ email, onSignOut }: { email?: string; onSignOut?: () => void }) {
  return (
    <header className="app-header">
      <span className="brand">Warmline</span>
      <span className="spacer" />
      {email && <span className="muted">{email}</span>}
      {onSignOut && (
        <button type="button" onClick={() => void onSignOut()}>
          Sign out
        </button>
      )}
    </header>
  );
}
