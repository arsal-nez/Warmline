import { type Bundle, type LiveEvent, pointChannel } from "@warmline/shared";
import { useCallback, useEffect, useState } from "react";
import { callApi } from "../api.js";

/** A bundle as shown in the UI: claimStatus may hold the client-only "TAKEN". */
export type UiBundle = Omit<Bundle, "claimStatus"> & {
  claimStatus: Bundle["claimStatus"] | "TAKEN";
};

export interface ClaimPayload {
  pointId: string;
  bundleId: string;
  runId: string;
  volunteerId: string;
  expectedVersion: number;
}

export interface DeliverPayload {
  pointId: string;
  bundleId: string;
  volunteerId: string;
  expectedVersion: number;
}

export interface UseBundlesDeps {
  /** Perform the guarded claim (defaults to POST /claim-bundle). */
  claim?: (payload: ClaimPayload) => Promise<{ ok: boolean }>;
  /** Perform the guarded delivery (defaults to POST /deliver-bundle). */
  deliver?: (payload: DeliverPayload) => Promise<{ ok: boolean }>;
  /** Subscribe to live bundle updates (defaults to AppSync Events). */
  subscribe?: (
    channel: string,
    onEvent: (bundle: Bundle) => void,
  ) => () => void;
}

async function defaultClaim(payload: ClaimPayload): Promise<{ ok: boolean }> {
  return callApi<{ ok: boolean }>("/claim-bundle", payload);
}

async function defaultDeliver(payload: DeliverPayload): Promise<{ ok: boolean }> {
  return callApi<{ ok: boolean }>("/deliver-bundle", payload);
}

function defaultSubscribe(
  channel: string,
  onEvent: (bundle: Bundle) => void,
): () => void {
  let closed = false;
  let close: (() => void) | undefined;
  (async () => {
    try {
      const { events } = await import("aws-amplify/data");
      const ch = await events.connect(channel);
      if (closed) {
        ch.close();
        return;
      }
      const sub = ch.subscribe({
        next: (msg: { event?: { payload?: unknown } }) => {
          const event = msg.event as LiveEvent<Bundle> | undefined;
          if (event?.payload) onEvent(event.payload);
        },
        error: () => {},
      });
      close = () => {
        sub.unsubscribe();
        ch.close();
      };
    } catch {
      /* events not configured (dev) */
    }
  })();
  return () => {
    closed = true;
    close?.();
  };
}

/**
 * Live view of a collection point's bundles with an optimistic claim.
 *
 * The claim shows RESERVED immediately; the server's conditional write is the
 * referee. If it rejects (someone else won, or we were offline), we roll back
 * to the client-only TAKEN state and surface a clear message.
 */
export function useBundles(pointId: string, deps: UseBundlesDeps = {}) {
  const [bundles, setBundles] = useState<Record<string, UiBundle>>({});
  const subscribe = deps.subscribe ?? defaultSubscribe;
  const claimFn = deps.claim ?? defaultClaim;
  const deliverFn = deps.deliver ?? defaultDeliver;

  useEffect(() => {
    const unsub = subscribe(pointChannel(pointId), (b) => {
      setBundles((prev) => ({ ...prev, [b.bundleId]: b }));
    });
    return unsub;
    // subscribe/claimFn are stable for the default path; tests pass fresh deps
    // per render but the channel only depends on pointId.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pointId]);

  const claim = useCallback(
    async (bundle: UiBundle, runId: string, volunteerId: string) => {
      // Optimistic: reserve it in the UI right away.
      setBundles((prev) => ({
        ...prev,
        [bundle.bundleId]: { ...bundle, claimStatus: "RESERVED" },
      }));

      const res = await claimFn({
        pointId,
        bundleId: bundle.bundleId,
        runId,
        volunteerId,
        expectedVersion: bundle.version,
      });

      if (!res.ok) {
        setBundles((prev) => ({
          ...prev,
          [bundle.bundleId]: { ...bundle, claimStatus: "TAKEN" },
        }));
        throw new Error("This bundle was taken while you were offline.");
      }
      return res;
    },
    [pointId, claimFn],
  );

  const deliver = useCallback(
    async (bundle: UiBundle, volunteerId: string) => {
      // Optimistic: mark delivered right away; the server's guarded write is the
      // referee and the live update corrects the version.
      setBundles((prev) => ({
        ...prev,
        [bundle.bundleId]: { ...bundle, claimStatus: "DELIVERED" },
      }));

      const res = await deliverFn({
        pointId,
        bundleId: bundle.bundleId,
        volunteerId,
        expectedVersion: bundle.version,
      });

      if (!res.ok) {
        setBundles((prev) => ({ ...prev, [bundle.bundleId]: bundle }));
        throw new Error("Could not mark delivered — it may have changed.");
      }
      return res;
    },
    [pointId, deliverFn],
  );

  return { bundles: Object.values(bundles), claim, deliver };
}
