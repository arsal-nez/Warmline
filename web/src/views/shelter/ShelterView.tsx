import { ITEM_TYPES, type Need, URGENCIES } from "@warmline/shared";
import { type FormEvent, useMemo, useState } from "react";
import { useOptionalSession } from "../../auth.js";
import { type UseNeedsDeps, useNeeds } from "../../hooks/useNeeds.js";
import { isLocal, subscribeNeedsSSE } from "../../local.js";

/** Shelter view — post and update needs, watch them get met. */
export function ShelterView({
  shelterId: shelterIdProp,
  deps,
}: {
  shelterId?: string;
  deps?: UseNeedsDeps;
} = {}) {
  const session = useOptionalSession();
  const shelterId = shelterIdProp ?? session?.sub ?? "demo-shelter";
  // In local mode, stream needs over SSE so posts appear live across tabs. An
  // explicit `deps` prop (tests) always wins.
  const effectiveDeps = useMemo<UseNeedsDeps>(
    () =>
      deps ??
      (isLocal()
        ? { subscribe: (ch, onEvent) => subscribeNeedsSSE(ch, onEvent) }
        : {}),
    [deps],
  );
  const { needs, post, update } = useNeeds(shelterId, effectiveDeps);

  const [type, setType] = useState<Need["type"]>("kids-blanket");
  const [qty, setQty] = useState(10);
  const [urgency, setUrgency] = useState<Need["urgency"]>("high");
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await post({ type, qty, urgency });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not post the need.");
    }
  }

  // Manage a posted need through its lifecycle. The guarded update rides the
  // need's version, so a stale edit fails cleanly instead of clobbering.
  async function changeNeed(
    need: Need,
    patch: { status?: Need["status"]; qty?: number },
  ) {
    setError(null);
    try {
      await update({ needId: need.needId, expectedVersion: need.version, ...patch });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update the need.");
    }
  }

  return (
    <section aria-labelledby="view-title">
      <h1 id="view-title">Shelter</h1>
      <p className="muted">
        Post what you need and how urgently. Change it anytime — even while a
        runner is on the way.
      </p>

      <form className="stack" onSubmit={submit}>
        <label>
          Item
          <select
            value={type}
            onChange={(e) => setType(e.target.value as Need["type"])}
          >
            {ITEM_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
        <label>
          Quantity
          <input
            type="number"
            min={1}
            value={qty}
            onChange={(e) => setQty(Math.max(1, Number(e.target.value)))}
          />
        </label>
        <label>
          Urgency
          <select
            value={urgency}
            onChange={(e) => setUrgency(e.target.value as Need["urgency"])}
          >
            {URGENCIES.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
        </label>
        <button type="submit">Post need</button>
      </form>

      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}

      <ul aria-label="Current needs" className="cards">
        {needs.map((n) => (
          <li key={n.needId} className="card">
            <strong>{`${n.qty}× ${n.type}`}</strong>
            <span className={`badge urgency-${n.urgency}`}>{n.urgency}</span>
            <span key={n.status} className={`badge status-${n.status}`}>
              {n.status}
            </span>
            {(n.status === "OPEN" || n.status === "RESERVED") && (
              <span className="row-actions">
                <button
                  type="button"
                  onClick={() => void changeNeed(n, { status: "FULFILLED" })}
                >
                  Mark fulfilled
                </button>
                <button
                  type="button"
                  className="subtle"
                  onClick={() => void changeNeed(n, { status: "CANCELLED" })}
                >
                  Cancel
                </button>
              </span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
