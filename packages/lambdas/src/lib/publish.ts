/**
 * Publish a live update to AppSync Events so every subscribed client updates in
 * ~1s. Configured by environment; when the endpoint/key are absent (local dev,
 * unit tests) it is a safe no-op, so handlers can call it unconditionally.
 *
 * The AppSync Events HTTP publish endpoint accepts a channel and a list of
 * JSON-string events with an API-key header.
 */
import type { LiveEvent } from "@warmline/shared";

export type PublishFn = (channel: string, event: LiveEvent) => Promise<void>;

export const publishLive: PublishFn = async (channel, event) => {
  const endpoint = process.env.EVENTS_API_HTTP_ENDPOINT;
  const apiKey = process.env.EVENTS_API_KEY;
  if (!endpoint || !apiKey) return; // not configured — no-op

  const res = await fetch(`${endpoint.replace(/\/$/, "")}/event`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
    },
    body: JSON.stringify({ channel, events: [JSON.stringify(event)] }),
  });
  if (!res.ok) {
    throw new Error(`AppSync Events publish failed: ${res.status} ${res.statusText}`);
  }
};

/** Build a LiveEvent with a timestamp. */
export function liveEvent<T>(type: LiveEvent["type"], payload: T): LiveEvent<T> {
  return { type, payload, at: new Date().toISOString() };
}
