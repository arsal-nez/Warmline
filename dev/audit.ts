/**
 * Audit log: turn a live mutation event into one human-readable line for the
 * organizer's activity feed. Pure and dependency-free so it is easy to test; the
 * server adds an id and timestamp and broadcasts the result on the dashboard
 * channel. Snapshot and non-mutation events map to null (nothing to log).
 */
import type { Bundle, LiveEvent, Need } from "@warmline/shared";

export type AuditKind = "intake" | "claim" | "deliver" | "need" | "update";

export interface AuditLine {
  kind: AuditKind;
  text: string;
}

export interface AuditEntry extends AuditLine {
  id: string;
  at: string;
}

export function toAuditLine(event: LiveEvent): AuditLine | null {
  const payload = event.payload as Record<string, unknown>;
  switch (event.type) {
    case "BUNDLE_ADDED": {
      const bundles = (payload?.bundles as Bundle[] | undefined) ?? [];
      if (bundles.length === 0) return null;
      const summary = bundles.map((b) => `${b.count}× ${b.type}`).join(", ");
      return {
        kind: "intake",
        text: `Logged ${bundles.length} bundle${bundles.length > 1 ? "s" : ""}: ${summary}`,
      };
    }
    case "BUNDLE_CLAIMED": {
      const b = payload as unknown as Bundle;
      return {
        kind: "claim",
        text: `Reserved ${b.count}× ${b.type}${b.claimedBy ? ` by ${b.claimedBy}` : ""}`,
      };
    }
    case "BUNDLE_UPDATED": {
      const b = payload as unknown as Bundle;
      if (b.claimStatus === "DELIVERED") {
        return { kind: "deliver", text: `Delivered ${b.count}× ${b.type}` };
      }
      return { kind: "update", text: `${b.type} → ${b.claimStatus}` };
    }
    case "NEED_POSTED": {
      const n = payload as unknown as Need;
      return { kind: "need", text: `Need posted: ${n.qty}× ${n.type} (${n.urgency})` };
    }
    case "NEED_UPDATED": {
      const n = payload as unknown as Need;
      return { kind: "update", text: `Need ${n.status.toLowerCase()}: ${n.qty}× ${n.type}` };
    }
    default:
      return null;
  }
}
