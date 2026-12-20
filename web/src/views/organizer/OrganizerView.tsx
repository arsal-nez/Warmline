import type { Bundle, Need, Urgency } from "@warmline/shared";
import { useEffect, useMemo, useState } from "react";
import { useBundles } from "../../hooks/useBundles.js";
import { useNeeds } from "../../hooks/useNeeds.js";
import {
  type AuditEntry,
  isLocal,
  subscribeAudit,
  subscribeNeedsSSE,
  subscribeSSE,
} from "../../local.js";

const DEMO_POINT_ID = "demo-point";
const DEMO_SHELTER_ID = "demo-shelter";

const URGENCY_WEIGHT: Record<Urgency, number> = {
  low: 1,
  medium: 2,
  high: 3,
  critical: 4,
};

/**
 * Organizer view — a live dashboard over the same streams the runner and shelter
 * see. Stock by availability, open needs weighted by urgency, and suggested
 * matches (available stock that fits an open need) update the moment anyone
 * claims a bundle or posts a need — no reload.
 */
export function OrganizerView() {
  const bundleSub = useMemo(
    () =>
      isLocal()
        ? (ch: string, onEvent: (b: Bundle) => void) => subscribeSSE(ch, onEvent)
        : undefined,
    [],
  );
  const needsSub = useMemo(
    () =>
      isLocal()
        ? (ch: string, onEvent: (n: Need) => void) => subscribeNeedsSSE(ch, onEvent)
        : undefined,
    [],
  );

  const { bundles } = useBundles(DEMO_POINT_ID, bundleSub ? { subscribe: bundleSub } : {});
  const { needs } = useNeeds(DEMO_SHELTER_ID, needsSub ? { subscribe: needsSub } : {});

  // Live activity feed — newest first, de-duplicated across snapshot replays.
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  useEffect(() => {
    if (!isLocal()) return;
    return subscribeAudit((entry) =>
      setAudit((prev) =>
        prev.some((e) => e.id === entry.id) ? prev : [entry, ...prev].slice(0, 30),
      ),
    );
  }, []);

  const available = bundles.filter((b) => b.claimStatus === "AVAILABLE");
  const delivered = bundles.filter((b) => b.claimStatus === "DELIVERED");
  const reserved = bundles.filter(
    (b) => b.claimStatus === "RESERVED" || b.claimStatus === "IN_TRANSIT",
  );
  const openNeeds = needs.filter((n) => n.status === "OPEN");
  const unmetScore = openNeeds.reduce(
    (sum, n) => sum + n.qty * URGENCY_WEIGHT[n.urgency],
    0,
  );

  // Suggested matches: for each open need, available stock of the same type.
  const matches = openNeeds
    .map((n) => ({
      need: n,
      fits: available.filter((b) => b.type === n.type),
    }))
    .filter((m) => m.fits.length > 0);

  return (
    <section aria-labelledby="view-title">
      <h1 id="view-title">Organizer</h1>
      <p className="muted">
        Live across every point and shelter — stock, unmet need weighted by
        urgency, and where to send what.
      </p>
      <p className="live">
        <span className="live-dot" aria-hidden="true" />
        Live
      </p>

      <div className="stats">
        <div className="stat">
          <span className="stat-num">{available.length}</span>
          <span className="muted">bundles available</span>
        </div>
        <div className="stat">
          <span className="stat-num">{reserved.length}</span>
          <span className="muted">reserved / en route</span>
        </div>
        <div className="stat">
          <span className="stat-num">{delivered.length}</span>
          <span className="muted">delivered</span>
        </div>
        <div className="stat">
          <span className="stat-num">{openNeeds.length}</span>
          <span className="muted">open needs</span>
        </div>
        <div className="stat">
          <span className="stat-num">{unmetScore}</span>
          <span className="muted">unmet (urgency-weighted)</span>
        </div>
      </div>

      <h2>Suggested matches</h2>
      <ul aria-label="Suggested matches" className="cards">
        {matches.map(({ need, fits }) => {
          const onHand = fits.reduce((s, b) => s + b.count, 0);
          return (
            <li key={need.needId} className="card">
              <strong>{`${need.qty}× ${need.type}`}</strong>
              <span className={`badge urgency-${need.urgency}`}>{need.urgency}</span>
              <span className="muted">{`${onHand} on hand → send from ${DEMO_POINT_ID}`}</span>
            </li>
          );
        })}
        {matches.length === 0 && (
          <li className="muted">No available stock fits an open need right now.</li>
        )}
      </ul>

      <h2>Open needs</h2>
      <ul aria-label="Open needs" className="cards">
        {openNeeds.map((n) => (
          <li key={n.needId} className="card">
            <strong>{`${n.qty}× ${n.type}`}</strong>
            <span className={`badge urgency-${n.urgency}`}>{n.urgency}</span>
            <span key={n.status} className={`badge status-${n.status}`}>
              {n.status}
            </span>
          </li>
        ))}
        {openNeeds.length === 0 && <li className="muted">No open needs.</li>}
      </ul>

      <h2>Activity</h2>
      <ul aria-label="Activity log" className="log">
        {audit.map((e) => (
          <li key={e.id} className={`log-row kind-${e.kind}`}>
            <span className="log-time">
              {new Date(e.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
            </span>
            <span className="log-text">{e.text}</span>
          </li>
        ))}
        {audit.length === 0 && <li className="muted">No activity yet.</li>}
      </ul>
    </section>
  );
}
