import type { LiveEvent } from "@warmline/shared";
import { describe, expect, it, vi } from "vitest";
import { LiveBus } from "../live-bus.js";

const evt = (type: LiveEvent["type"]): LiveEvent => ({
  type,
  payload: {},
  at: "2026-12-20T00:00:00.000Z",
});

describe("LiveBus (in-memory stand-in for AppSync Events)", () => {
  it("delivers an event only to subscribers of that channel", async () => {
    const bus = new LiveBus();
    const a = vi.fn();
    const b = vi.fn();
    bus.subscribe("point/p1", a);
    bus.subscribe("point/p2", b);

    await bus.publish("point/p1", evt("BUNDLE_CLAIMED"));

    expect(a).toHaveBeenCalledTimes(1);
    expect(b).not.toHaveBeenCalled();
  });

  it("stops delivering after unsubscribe", async () => {
    const bus = new LiveBus();
    const a = vi.fn();
    const off = bus.subscribe("point/p1", a);
    off();

    await bus.publish("point/p1", evt("RUN_UPDATED"));

    expect(a).not.toHaveBeenCalled();
  });
});
