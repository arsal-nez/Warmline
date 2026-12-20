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
  const { bundles, claim } = useBundles(DEMO_POINT_ID, subscribe ? { subscribe } : {});
  const runId = useMemo(() => `run-${Math.random().toString(36).slice(2, 8)}`, []);
  const me = getDevIdentity();
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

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
    </section>
  );
}
