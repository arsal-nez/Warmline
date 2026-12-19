import {
  type ReactNode,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

export interface Session {
  sub: string;
  groups: string[];
  email?: string;
}

interface AuthState {
  session: Session | null;
  loading: boolean;
  configured: boolean;
  signOut: () => Promise<void>;
  setSession: (s: Session | null) => void;
}

const AuthContext = createContext<AuthState | null>(null);

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within <AuthProvider>");
  return ctx;
}

/** The current session without requiring a provider — null when unwrapped. */
export function useOptionalSession(): Session | null {
  return useContext(AuthContext)?.session ?? null;
}

export function AuthProvider({
  children,
  configured,
}: {
  children: ReactNode;
  configured: boolean;
}) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(configured);

  useEffect(() => {
    if (!configured) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const { fetchAuthSession, getCurrentUser } = await import("aws-amplify/auth");
        const authSession = await fetchAuthSession();
        const payload = authSession.tokens?.idToken?.payload ?? {};
        const groupsRaw = payload["cognito:groups"];
        const groups = Array.isArray(groupsRaw) ? groupsRaw.map(String) : [];
        const user = await getCurrentUser();
        if (!cancelled) {
          setSession({
            sub: user.userId,
            groups,
            email: typeof payload.email === "string" ? payload.email : undefined,
          });
        }
      } catch {
        if (!cancelled) setSession(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [configured]);

  const signOut = useCallback(async () => {
    if (configured) {
      const { signOut: amplifySignOut } = await import("aws-amplify/auth");
      await amplifySignOut();
    }
    setSession(null);
  }, [configured]);

  const value = useMemo<AuthState>(
    () => ({ session, loading, configured, signOut, setSession }),
    [session, loading, configured, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
