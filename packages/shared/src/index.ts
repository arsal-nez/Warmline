/**
 * @warmline/shared — domain types, key schema, and event shapes shared by the
 * Lambda writers, the agents' tool payloads, and the web client.
 *
 * Keeping keys and entity shapes in one place is what keeps the single-table
 * design honest: every writer and reader builds keys the same way.
 */

export const WARMLINE = "warmline" as const;

export * from "./keys.js";
export * from "./entities.js";
export * from "./events.js";
export * from "./roles.js";
