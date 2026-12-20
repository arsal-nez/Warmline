/**
 * In-memory per-channel pub/sub that stands in for AppSync Events in local dev.
 * Handlers call `bus.publish` through the same PublishFn signature they use in
 * production; the HTTP server fans each event out to the SSE clients subscribed
 * to that channel. DEV ONLY.
 */
import type { LiveEvent } from "@warmline/shared";

export type Listener = (event: LiveEvent) => void;

export class LiveBus {
  private readonly channels = new Map<string, Set<Listener>>();

  /** Subscribe to a channel; returns an unsubscribe function. */
  subscribe(channel: string, listener: Listener): () => void {
    let set = this.channels.get(channel);
    if (!set) {
      set = new Set();
      this.channels.set(channel, set);
    }
    set.add(listener);
    return () => {
      const current = this.channels.get(channel);
      current?.delete(listener);
      if (current && current.size === 0) this.channels.delete(channel);
    };
  }

  /** Deliver an event to every current subscriber of the channel. */
  async publish(channel: string, event: LiveEvent): Promise<void> {
    const set = this.channels.get(channel);
    if (!set) return;
    for (const listener of [...set]) listener(event);
  }
}
