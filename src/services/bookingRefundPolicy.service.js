/**
 * Server-side refund eligibility for guest cancellations (never trust the client amount).
 * Policy: 1h grace from booking time → full refund; else &gt;48h before check-in → full;
 * &gt;24h → 50%; otherwise 0 AED.
 */

const MS_HOUR = 3600000;
/** First hour after booking: always full refund (pro UX). */
export const GRACE_PERIOD_MS = MS_HOUR;

/**
 * Check-in instant used for policy (noon UTC on the DATEONLY check-in day).
 * @param {string} checkInYmd
 */
export function checkInInstant(checkInYmd) {
  return new Date(`${String(checkInYmd).trim()}T12:00:00.000Z`);
}

/**
 * @param {{
 *   checkIn: string;
 *   totalAmount: string | number;
 *   createdAt?: Date | string | null;
 * }} booking
 * @param {Date} [now]
 * @returns {{ refundAed: number; tier: "grace" | "full" | "half" | "none"; hoursToCheckIn: number }}
 */
export function calculateGuestRefundAed(booking, now = new Date()) {
  const total = Number(booking.totalAmount);
  if (!Number.isFinite(total) || total <= 0) {
    return { refundAed: 0, tier: "none", hoursToCheckIn: NaN };
  }

  const created = booking.createdAt ? new Date(booking.createdAt) : null;
  if (created && !Number.isNaN(created.getTime()) && now.getTime() - created.getTime() < GRACE_PERIOD_MS) {
    return { refundAed: round2(total), tier: "grace", hoursToCheckIn: hoursUntilCheckIn(booking.checkIn, now) };
  }

  const hours = hoursUntilCheckIn(booking.checkIn, now);
  if (!Number.isFinite(hours)) {
    return { refundAed: 0, tier: "none", hoursToCheckIn: hours };
  }

  if (hours > 48) {
    return { refundAed: round2(total), tier: "full", hoursToCheckIn: hours };
  }
  if (hours > 24) {
    return { refundAed: round2(total * 0.5), tier: "half", hoursToCheckIn: hours };
  }
  return { refundAed: 0, tier: "none", hoursToCheckIn: hours };
}

/**
 * @param {string} checkInYmd
 * @param {Date} now
 */
export function hoursUntilCheckIn(checkInYmd, now) {
  const t = checkInInstant(checkInYmd).getTime();
  if (Number.isNaN(t)) return NaN;
  return (t - now.getTime()) / MS_HOUR;
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

/**
 * Human copy for UI / emails.
 * @param {string} checkInYmd
 */
export function fullRefundDeadlineIso(checkInYmd) {
  const t = checkInInstant(checkInYmd).getTime() - 48 * MS_HOUR;
  return new Date(t).toISOString();
}
