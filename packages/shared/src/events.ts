/**
 * Live-update event shapes and channel builders for AppSync Events. One source
 * of channel names so the publishers (Lambda) and subscribers (web) agree.
 */

export const LIVE_EVENT_TYPES = [
  "BUNDLE_ADDED",
  "BUNDLE_CLAIMED",
  "BUNDLE_UPDATED",
  "NEED_POSTED",
  "NEED_UPDATED",
  "RUN_UPDATED",
  "RECONCILED",
  "DASHBOARD",
] as const;
export type LiveEventType = (typeof LIVE_EVENT_TYPES)[number];

export interface LiveEvent<T = unknown> {
  type: LiveEventType;
  payload: T;
  at: string;
}

/** Per collection-point stock updates. */
export const pointChannel = (pointId: string): string => `point/${pointId}`;

/** Per shelter need updates. */
export const shelterChannel = (shelterId: string): string =>
  `shelter/${shelterId}`;

/** Per run status/route updates. */
export const runChannel = (runId: string): string => `run/${runId}`;

/** The organizer dashboard feed. */
export const DASHBOARD_CHANNEL = "org/dashboard" as const;
