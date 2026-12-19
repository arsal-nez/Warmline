/**
 * Entity shapes and their zod schemas. Handlers validate input against these
 * before any AWS call, and the web client reuses the inferred types.
 */
import { z } from "zod";

// --- Enumerations ---------------------------------------------------------

export const ITEM_TYPES = [
  "adult-jacket",
  "kids-jacket",
  "adult-blanket",
  "kids-blanket",
  "sleeping-bag",
  "socks",
  "gloves",
  "hat",
  "other",
] as const;
export const ItemTypeSchema = z.enum(ITEM_TYPES);
export type ItemType = z.infer<typeof ItemTypeSchema>;

export const URGENCIES = ["low", "medium", "high", "critical"] as const;
export const UrgencySchema = z.enum(URGENCIES);
export type Urgency = z.infer<typeof UrgencySchema>;

export const CONDITIONS = ["new", "good", "worn"] as const;
export const ConditionSchema = z.enum(CONDITIONS);
export type Condition = z.infer<typeof ConditionSchema>;

export const CLAIM_STATUSES = [
  "AVAILABLE",
  "RESERVED",
  "IN_TRANSIT",
  "DELIVERED",
] as const;
export const ClaimStatusSchema = z.enum(CLAIM_STATUSES);
export type ClaimStatus = z.infer<typeof ClaimStatusSchema>;

export const NEED_STATUSES = [
  "OPEN",
  "RESERVED",
  "FULFILLED",
  "CANCELLED",
] as const;
export const NeedStatusSchema = z.enum(NEED_STATUSES);
export type NeedStatus = z.infer<typeof NeedStatusSchema>;

export const RUN_STATUSES = [
  "PLANNED",
  "CLAIMED",
  "IN_PROGRESS",
  "COMPLETED",
  "CANCELLED",
] as const;
export const RunStatusSchema = z.enum(RUN_STATUSES);
export type RunStatus = z.infer<typeof RunStatusSchema>;

export const RESERVATION_STATES = [
  "HELD",
  "PICKED_UP",
  "RELEASED",
  "DELIVERED",
] as const;
export const ReservationStateSchema = z.enum(RESERVATION_STATES);
export type ReservationState = z.infer<typeof ReservationStateSchema>;

// --- Shared value objects -------------------------------------------------

export const GeoSchema = z.object({ lat: z.number(), lng: z.number() });
export type Geo = z.infer<typeof GeoSchema>;

// --- Entities -------------------------------------------------------------

export const CollectionPointSchema = z.object({
  pointId: z.string().min(1),
  name: z.string().min(1),
  geo: GeoSchema,
});
export type CollectionPoint = z.infer<typeof CollectionPointSchema>;

export const BundleSchema = z.object({
  pointId: z.string().min(1),
  bundleId: z.string().min(1),
  type: ItemTypeSchema,
  count: z.number().int().positive(),
  condition: ConditionSchema,
  version: z.number().int().nonnegative(),
  claimStatus: ClaimStatusSchema,
  claimedBy: z.string().optional(),
  claimRun: z.string().optional(),
  updatedAt: z.string().optional(),
});
export type Bundle = z.infer<typeof BundleSchema>;

export const ShelterSchema = z.object({
  shelterId: z.string().min(1),
  name: z.string().min(1),
  geo: GeoSchema,
  geofenceRadiusM: z.number().positive().optional(),
});
export type Shelter = z.infer<typeof ShelterSchema>;

export const NeedSchema = z.object({
  shelterId: z.string().min(1),
  needId: z.string().min(1),
  type: ItemTypeSchema,
  qty: z.number().int().positive(),
  urgency: UrgencySchema,
  version: z.number().int().nonnegative(),
  status: NeedStatusSchema,
  updatedAt: z.string().optional(),
});
export type Need = z.infer<typeof NeedSchema>;

export const RunStopSchema = z.object({
  kind: z.enum(["pickup", "delivery"]),
  seq: z.number().int().nonnegative(),
  pointId: z.string().optional(),
  shelterId: z.string().optional(),
  bundleId: z.string().optional(),
  needId: z.string().optional(),
});
export type RunStop = z.infer<typeof RunStopSchema>;

export const RunSchema = z.object({
  runId: z.string().min(1),
  runner: z.string().min(1),
  status: RunStatusSchema,
  stops: z.array(RunStopSchema),
});
export type Run = z.infer<typeof RunSchema>;

export const ReservationSchema = z.object({
  runId: z.string().min(1),
  bundleId: z.string().min(1),
  ttl: z.number().int().positive(),
  state: ReservationStateSchema,
});
export type Reservation = z.infer<typeof ReservationSchema>;

export const LedgerEventSchema = z.object({
  eventId: z.string().min(1),
  entity: z.string().min(1),
  actor: z.string(),
  delta: z.number().optional(),
  claimStatus: ClaimStatusSchema.optional(),
  version: z.number().int().nonnegative().optional(),
  at: z.string().optional(),
});
export type LedgerEvent = z.infer<typeof LedgerEventSchema>;
