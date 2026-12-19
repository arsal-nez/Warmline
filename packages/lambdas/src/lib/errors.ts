/**
 * Typed domain errors. Handlers translate these into result shapes or HTTP
 * statuses; the point is that an expected outcome (a lost race, a stale
 * version, a forbidden caller) is never an unhandled AWS error and is never
 * silently swallowed.
 */

export class DomainError extends Error {
  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

/** A bundle was already claimed, or its version moved on. */
export class AlreadyClaimedError extends DomainError {}

/** The caller's expected version did not match the stored version. */
export class StaleVersionError extends DomainError {}

/** A multi-item transaction was cancelled (some item failed its condition). */
export class ConflictError extends DomainError {
  readonly reasons?: unknown;
  constructor(message: string, reasons?: unknown) {
    super(message);
    this.reasons = reasons;
  }
}

/** The caller is not authorized (wrong group, or not the owner). */
export class ForbiddenError extends DomainError {}

/** Input failed validation. */
export class ValidationError extends DomainError {}

/** The addressed entity does not exist. */
export class NotFoundError extends DomainError {}
