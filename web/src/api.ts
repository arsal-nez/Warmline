import { getConfig } from "./amplify.js";

/** Build the Authorization header from the current Cognito session, if any. */
export async function authHeader(): Promise<Record<string, string>> {
  try {
    const { fetchAuthSession } = await import("aws-amplify/auth");
    const session = await fetchAuthSession();
    const token = session.tokens?.idToken?.toString();
    return token ? { authorization: token } : {};
  } catch {
    return {};
  }
}

/** POST to a guarded API route with the caller's identity attached. */
export async function callApi<T>(path: string, body: unknown): Promise<T> {
  const cfg = getConfig();
  if (!cfg?.apiUrl) {
    throw new Error("Warmline API is not configured (deploy the backend first)");
  }
  const res = await fetch(`${cfg.apiUrl}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(await authHeader()) },
    body: JSON.stringify(body),
  });
  return (await res.json()) as T;
}
