import {
  type LiveEvent,
  type Need,
  shelterChannel,
} from "@warmline/shared";
import { useCallback, useEffect, useState } from "react";
import { callApi } from "../api.js";

export interface PostNeedFields {
  type: Need["type"];
  qty: number;
  urgency: Need["urgency"];
}

export interface UseNeedsDeps {
  post?: (input: PostNeedFields & { shelterId: string }) => Promise<{ need: Need }>;
  update?: (input: {
    shelterId: string;
    needId: string;
    expectedVersion: number;
    qty?: number;
    urgency?: Need["urgency"];
    status?: Need["status"];
  }) => Promise<{ need: Need }>;
  subscribe?: (channel: string, onEvent: (need: Need) => void) => () => void;
}

async function defaultPost(
  input: PostNeedFields & { shelterId: string },
): Promise<{ need: Need }> {
  return callApi<{ need: Need }>("/post-need", input);
}

async function defaultUpdate(input: {
  shelterId: string;
  needId: string;
  expectedVersion: number;
  qty?: number;
  urgency?: Need["urgency"];
  status?: Need["status"];
}): Promise<{ need: Need }> {
  return callApi<{ need: Need }>("/update-need", input);
}

function defaultSubscribe(
  channel: string,
  onEvent: (need: Need) => void,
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
        next: (msg: { event?: unknown }) => {
          const event = msg.event as LiveEvent<Need> | undefined;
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
 * Live view of a shelter's needs with an optimistic post. A new need shows
 * immediately as OPEN; on server confirmation the temp entry is swapped for the
 * real one, and on failure it is rolled back so the UI never shows a ghost.
 */
export function useNeeds(shelterId: string, deps: UseNeedsDeps = {}) {
  const [needs, setNeeds] = useState<Record<string, Need>>({});
  const subscribe = deps.subscribe ?? defaultSubscribe;
  const postFn = deps.post ?? defaultPost;
  const updateFn = deps.update ?? defaultUpdate;

  useEffect(() => {
    const unsub = subscribe(shelterChannel(shelterId), (n) => {
      setNeeds((prev) => ({ ...prev, [n.needId]: n }));
    });
    return unsub;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shelterId]);

  const post = useCallback(
    async (fields: PostNeedFields) => {
      const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const optimistic: Need = {
        shelterId,
        needId: tempId,
        version: 0,
        status: "OPEN",
        ...fields,
      };
      setNeeds((prev) => ({ ...prev, [tempId]: optimistic }));
      try {
        const { need } = await postFn({ shelterId, ...fields });
        setNeeds((prev) => {
          const next = { ...prev };
          delete next[tempId];
          next[need.needId] = need;
          return next;
        });
        return need;
      } catch (err) {
        setNeeds((prev) => {
          const next = { ...prev };
          delete next[tempId];
          return next;
        });
        throw err;
      }
    },
    [shelterId, postFn],
  );

  const update = useCallback(
    async (input: {
      needId: string;
      expectedVersion: number;
      qty?: number;
      urgency?: Need["urgency"];
      status?: Need["status"];
    }) => {
      const { need } = await updateFn({ shelterId, ...input });
      setNeeds((prev) => ({ ...prev, [need.needId]: need }));
      return need;
    },
    [shelterId, updateFn],
  );

  return { needs: Object.values(needs), post, update };
}
