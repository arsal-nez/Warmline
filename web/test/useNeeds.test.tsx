import type { Need } from "@warmline/shared";
import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { type UseNeedsDeps, useNeeds } from "../src/hooks/useNeeds.js";

function deps(post: UseNeedsDeps["post"]): UseNeedsDeps {
  return { post, subscribe: () => () => {} };
}

describe("useNeeds", () => {
  it("optimistically shows a posted need as OPEN before the server answers", async () => {
    let resolvePost!: (v: { need: Need }) => void;
    const pending = new Promise<{ need: Need }>((r) => {
      resolvePost = r;
    });
    const { result } = renderHook(() => useNeeds("sh1", deps(() => pending)));

    act(() => {
      void result.current
        .post({ type: "kids-blanket", qty: 10, urgency: "high" })
        .catch(() => {});
    });

    expect(result.current.needs).toHaveLength(1);
    expect(result.current.needs[0]?.status).toBe("OPEN");
    expect(result.current.needs[0]?.qty).toBe(10);

    const server: Need = {
      shelterId: "sh1",
      needId: "real-1",
      type: "kids-blanket",
      qty: 10,
      urgency: "high",
      version: 0,
      status: "OPEN",
    };
    await act(async () => {
      resolvePost({ need: server });
      await pending;
    });
    await waitFor(() => expect(result.current.needs[0]?.needId).toBe("real-1"));
  });

  it("rolls back the optimistic need when the post fails", async () => {
    const { result } = renderHook(() =>
      useNeeds("sh2", deps(async () => Promise.reject(new Error("offline")))),
    );
    await act(async () => {
      await result.current
        .post({ type: "socks", qty: 2, urgency: "low" })
        .catch(() => {});
    });
    expect(result.current.needs).toHaveLength(0);
  });

  it("surfaces needs pushed over the subscription", async () => {
    const pushed: Need = {
      shelterId: "sh3",
      needId: "n9",
      type: "gloves",
      qty: 4,
      urgency: "medium",
      version: 2,
      status: "OPEN",
    };
    const { result } = renderHook(() =>
      useNeeds("sh3", {
        post: async () => ({ need: pushed }),
        subscribe: (_c, cb) => {
          cb(pushed);
          return () => {};
        },
      }),
    );
    await waitFor(() => expect(result.current.needs).toHaveLength(1));
    expect(result.current.needs[0]?.needId).toBe("n9");
  });
});
