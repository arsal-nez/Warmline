import type { Bundle } from "@warmline/shared";
import { useMemo, useState } from "react";
import { type UiBundle, useBundles } from "../../hooks/useBundles.js";
import { getDevIdentity, isLocal, subscribeSSE } from "../../local.js";

const DEMO_POINT_ID = "demo-point";

/**
 * Runner view — the live stock at a collection point with an optimistic claim.
 * This is where HP0 (the double-claim race) shows up in the browser: open two
 * tabs as runners, both claim the same bundle, and exactly one wins while the
 * other rolls back — the server's conditional write is the referee.
 */
export function RunnerView() {
  const subscribe = useMemo(
    () =>
      isLocal()
        ? (channel: string, onEvent: (b: Bundle) => void) => subscribeSSE(channel, onEvent)
        : undefined,
    [],
  );
  const { bundles, claim, deliver } = useBundles(DEMO_POINT_ID, subscribe ? { subscribe } : {});
  const runId = useMemo(() => `run-${Math.random().toString(36).slice(2, 8)}`, []);
  const me = getDevIdentity();
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  // My run: bundles I hold that are still out for delivery.
  const myRun = bundles.filter(
    (b) =>
      b.claimedBy === me?.sub &&
      (b.claimStatus === "RESERVED" || b.claimStatus === "IN_TRANSIT"),
  );

  async function onClaim(bundle: UiBundle) {
    setError(null);
    setNote(null);
    try {
      await claim(bundle, runId, me?.sub ?? "anon");
      setNote(`Reserved ${bundle.count}× ${bundle.type}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not claim this bundle.");
    }
  }

  async function onDeliver(bundle: UiBundle) {
    setError(null);
    setNote(null);
    try {
      await deliver(bundle, me?.sub ?? "anon");
      setNote(`Delivered ${bundle.count}× ${bundle.type}. 🧣`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not mark delivered.");
    }
  }

  return (
    <section aria-labelledby="view-title">
      <h1 id="view-title">Runner</h1>
      <p className="muted">
        Live stock at the collection point. Claim a bundle for your run — the
        guarded write is the referee, so a bundle can be reserved by exactly one
        runner even if two of you tap it at once.
      </p>
      <p className="live">
        <span className="live-dot" aria-hidden="true" />
        Live
      </p>
      {me && <p className="muted">You are {me.sub}.</p>}

      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {note && <p className="muted">{note}</p>}

      <ul aria-label="Available stock" className="cards">
        {bundles.map((b) => {
          const claimable = b.claimStatus === "AVAILABLE";
          return (
            <li key={b.bundleId} className="card">
              <strong>{`${b.count}× ${b.type}`}</strong>
              <span className="muted">{b.condition}</span>
              <span key={b.claimStatus} className={`badge status-${b.claimStatus}`}>
                {b.claimStatus}
              </span>
              <button type="button" disabled={!claimable} onClick={() => void onClaim(b)}>
                {claimable ? "Claim" : "Taken"}
              </button>
            </li>
          );
        })}
        {bundles.length === 0 && <li className="muted">No stock yet.</li>}
      </ul>

      <h2>My run</h2>
      <ul aria-label="My run" className="cards">
        {myRun.map((b) => (
          <li key={b.bundleId} className="card">
            <strong>{`${b.count}× ${b.type}`}</strong>
            <span key={b.claimStatus} className={`badge status-${b.claimStatus}`}>
              {b.claimStatus}
            </span>
            <button type="button" onClick={() => void onDeliver(b)}>
              Mark delivered
            </button>
          </li>
        ))}
        {myRun.length === 0 && (
          <li className="muted">Claim a bundle to start your run.</li>
        )}
      </ul>
    </section>
  );
}
