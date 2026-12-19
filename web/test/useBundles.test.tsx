import type { Bundle } from "@warmline/shared";
import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { type UseBundlesDeps, useBundles } from "../src/hooks/useBundles.js";

const available: Bundle = {
  pointId: "p1",
  bundleId: "b1",
  type: "adult-jacket",
  count: 3,
  condition: "good",
  version: 0,
  claimStatus: "AVAILABLE",
};

function depsWith(claim: UseBundlesDeps["claim"]): UseBundlesDeps {
  return {
    claim,
    subscribe: (_channel, onEvent) => {
      onEvent(available);
      return () => {};
    },
  };
}

describe("useBundles", () => {
  it("surfaces bundles pushed over the subscription", async () => {
    const { result } = renderHook(() =>
      useBundles("p1", depsWith(async () => ({ ok: true }))),
    );
    await waitFor(() => expect(result.current.bundles).toHaveLength(1));
    expect(result.current.bundles[0]?.claimStatus).toBe("AVAILABLE");
  });

  it("optimistically shows RESERVED, then rolls back to TAKEN on rejection", async () => {
    let resolveClaim!: (v: { ok: boolean }) => void;
    const pending = new Promise<{ ok: boolean }>((r) => {
      resolveClaim = r;
    });
    const { result } = renderHook(() => useBundles("p1", depsWith(() => pending)));
    await waitFor(() => expect(result.current.bundles).toHaveLength(1));

    let claimError: unknown;
    act(() => {
      void result.current
        .claim(result.current.bundles[0]!, "r1", "vol1")
        .catch((e) => {
          claimError = e;
        });
    });

    // Optimistic: shown as RESERVED immediately, before the server answers.
    expect(result.current.bundles[0]?.claimStatus).toBe("RESERVED");

    await act(async () => {
      resolveClaim({ ok: false });
      await pending.catch(() => {});
    });

    await waitFor(() =>
      expect(result.current.bundles[0]?.claimStatus).toBe("TAKEN"),
    );
    expect(claimError).toBeInstanceOf(Error);
    expect((claimError as Error).message).toMatch(/taken while you were offline/i);
  });

  it("keeps RESERVED when the claim succeeds", async () => {
    const { result } = renderHook(() =>
      useBundles("p1", depsWith(async () => ({ ok: true }))),
    );
    await waitFor(() => expect(result.current.bundles).toHaveLength(1));
    await act(async () => {
      await result.current.claim(result.current.bundles[0]!, "r1", "vol1");
    });
    expect(result.current.bundles[0]?.claimStatus).toBe("RESERVED");
  });
});
