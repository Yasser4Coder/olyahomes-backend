/** Application roles — keep in sync with `users.role` ENUM in DB. */
export const USER_ROLES = Object.freeze({
  CLIENT: "client",
  ADMIN: "admin",
  OWNER: "owner",
});

export const PROPERTY_STATUSES = Object.freeze({
  DRAFT: "draft",
  PUBLISHED: "published",
  ARCHIVED: "archived",
  SUSPENDED: "suspended",
});

export const BOOKING_STATUSES = Object.freeze({
  PENDING_PAYMENT: "pending_payment",
  PENDING_HOST: "pending_host",
  CONFIRMED: "confirmed",
  CANCELLED: "cancelled",
  COMPLETED: "completed",
  REJECTED: "rejected",
});

export const PAYMENT_STATUSES = Object.freeze({
  PENDING: "pending",
  PROCESSING: "processing",
  SUCCEEDED: "succeeded",
  FAILED: "failed",
  CANCELED: "canceled",
  REFUNDED_PARTIAL: "refunded_partial",
  REFUNDED_FULL: "refunded_full",
});

/** Guest cancellation reason (stored on refund record). */
export const CANCELLATION_REASONS = Object.freeze({
  CHANGE_OF_PLAN: "change_of_plan",
  EMERGENCY: "emergency",
  FOUND_ALTERNATIVE: "found_alternative",
  DATES_WRONG: "dates_wrong",
  OTHER: "other",
});

/** Denormalized on `bookings` for quick reads. */
export const BOOKING_REFUND_STATUS = Object.freeze({
  NONE: "none",
  PENDING: "pending",
  PROCESSED: "processed",
  NOT_ELIGIBLE: "not_eligible",
});

/** Refund audit row (`refunds` table). */
export const REFUND_RECORD_STATUS = Object.freeze({
  PENDING: "pending",
  APPROVED: "approved",
  REJECTED: "rejected",
  PROCESSED: "processed",
});
