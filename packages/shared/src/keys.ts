/**
 * Single-table key schema. Every writer and reader builds keys here so the
 * partitioning stays consistent across the whole system.
 */

export interface TableKey {
  pk: string;
  sk: string;
}

/** Collection point metadata: `POINT#<id>` / `META`. */
export const pointKey = (pointId: string): TableKey => ({
  pk: `POINT#${pointId}`,
  sk: "META",
});

/** Inventory bundle, stored under its collection point. */
export const bundleKey = (pointId: string, bundleId: string): TableKey => ({
  pk: `POINT#${pointId}`,
  sk: `BUNDLE#${bundleId}`,
});

/** Shelter metadata: `SHELTER#<id>` / `META`. */
export const shelterKey = (shelterId: string): TableKey => ({
  pk: `SHELTER#${shelterId}`,
  sk: "META",
});

/** Need, stored under its shelter. */
export const needKey = (shelterId: string, needId: string): TableKey => ({
  pk: `SHELTER#${shelterId}`,
  sk: `NEED#${needId}`,
});

/** Run metadata: `RUN#<id>` / `META`. */
export const runKey = (runId: string): TableKey => ({
  pk: `RUN#${runId}`,
  sk: "META",
});

/** Soft reservation, stored under its run and addressed by bundle. */
export const resvKey = (runId: string, bundleId: string): TableKey => ({
  pk: `RUN#${runId}`,
  sk: `RESV#${bundleId}`,
});

/**
 * Immutable ledger event, partitioned by date and sorted by `ts#id` so a day's
 * events read back in order.
 */
export const ledgerKey = (date: string, ts: number, id: string): TableKey => ({
  pk: `LEDGER#${date}`,
  sk: `EVT#${ts}#${id}`,
});
