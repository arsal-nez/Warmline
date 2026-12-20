/**
 * Local-dev mode. When the app is served with `VITE_LOCAL_API` pointing at the
 * dev harness (dev/main.ts), the web talks to that plain-HTTP API + SSE stream
 * instead of the deployed AppSync/API Gateway. Each browser tab gets its own
 * dev identity so two tabs can contend as different volunteers — that is what
 * makes the double-claim race visible in the browser.
 *
 * This module is inert in a real deployment (VITE_LOCAL_API unset).
 */
import { DASHBOARD_CHANNEL } from "@warmline/shared";
import type { Bundle, LiveEvent, Need } from "@warmline/shared";

const LOCAL_API = (import.meta.env.VITE_LOCAL_API as string | undefined)?.replace(/\/$/, "");

export function isLocal(): boolean {
  return !!LOCAL_API;
}

export function localApiUrl(): string | undefined {
  return LOCAL_API;
}

export interface DevIdentity {
  sub: string;
  groups: string[];
}

const KEY = "warmline.dev";

export function getDevIdentity(): DevIdentity | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as DevIdentity) : null;
  } catch {
    return null;
  }
}

/**
 * Choose a role for this tab and persist a distinct per-tab identity. Reuses the
 * tab's existing sub when the role is unchanged, so a reload keeps the same
 * volunteer; a different tab (fresh sessionStorage) gets its own sub.
 */
export function setDevRole(role: string): DevIdentity {
  const existing = getDevIdentity();
  const sub =
    existing && existing.groups[0] === role
      ? existing.sub
      : `${role}-${Math.random().toString(36).slice(2, 8)}`;
  const id: DevIdentity = { sub, groups: [role] };
  try {
    sessionStorage.setItem(KEY, JSON.stringify(id));
  } catch {
    /* sessionStorage unavailable — identity just won't persist */
  }
  return id;
}

/**
 * Subscribe to a channel over SSE. Calls `onBundle` for every bundle carried by
 * any event — the initial snapshot (BUNDLE_ADDED with bundles[]) and each live
 * update (BUNDLE_CLAIMED / BUNDLE_UPDATED with a single bundle). Returns an
 * unsubscribe function.
 */
export function subscribeSSE(channel: string, onBundle: (bundle: Bundle) => void): () => void {
  if (!LOCAL_API) return () => {};
  const es = new EventSource(`${LOCAL_API}/events?channel=${encodeURIComponent(channel)}`);
  es.onmessage = (msg) => {
    try {
      const event = JSON.parse(msg.data) as LiveEvent;
      const payload = event.payload as { bundles?: Bundle[] } & Partial<Bundle>;
      if (payload && Array.isArray(payload.bundles)) {
        for (const b of payload.bundles) onBundle(b);
      } else if (payload && typeof payload.bundleId === "string") {
        onBundle(payload as Bundle);
      }
    } catch {
      /* ignore malformed frames */
    }
  };
  return () => es.close();
}

/** One line in the organizer's live activity feed. */
export interface AuditEntry {
  id: string;
  at: string;
  kind: string;
  text: string;
}

/**
 * Subscribe to the organizer dashboard's activity feed over SSE. Calls `onEntry`
 * for the replayed recent history on connect and for each live mutation after.
 */
export function subscribeAudit(onEntry: (entry: AuditEntry) => void): () => void {
  if (!LOCAL_API) return () => {};
  const es = new EventSource(
    `${LOCAL_API}/events?channel=${encodeURIComponent(DASHBOARD_CHANNEL)}`,
  );
  es.onmessage = (msg) => {
    try {
      const event = JSON.parse(msg.data) as LiveEvent;
      const payload = event.payload as Partial<AuditEntry> | undefined;
      if (payload && typeof payload.id === "string" && typeof payload.text === "string") {
        onEntry(payload as AuditEntry);
      }
    } catch {
      /* ignore malformed frames */
    }
  };
  return () => es.close();
}

/**
 * Subscribe to a shelter channel over SSE. Calls `onNeed` for every need carried
 * by any event — the initial snapshot (needs[]) and each live update (a single
 * need from NEED_POSTED / NEED_UPDATED). Returns an unsubscribe function.
 */
export function subscribeNeedsSSE(channel: string, onNeed: (need: Need) => void): () => void {
  if (!LOCAL_API) return () => {};
  const es = new EventSource(`${LOCAL_API}/events?channel=${encodeURIComponent(channel)}`);
  es.onmessage = (msg) => {
    try {
      const event = JSON.parse(msg.data) as LiveEvent;
      const payload = event.payload as { needs?: Need[] } & Partial<Need>;
      if (payload && Array.isArray(payload.needs)) {
        for (const n of payload.needs) onNeed(n);
      } else if (payload && typeof payload.needId === "string") {
        onNeed(payload as Need);
      }
    } catch {
      /* ignore malformed frames */
    }
  };
  return () => es.close();
}
