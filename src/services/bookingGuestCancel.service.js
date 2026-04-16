import { sequelize } from "../models/index.js";
import { Booking, Payment, Property, Refund, User } from "../models/index.js";
import {
  BOOKING_REFUND_STATUS,
  BOOKING_STATUSES,
  CANCELLATION_REASONS,
  PAYMENT_STATUSES,
  REFUND_RECORD_STATUS,
} from "../config/constants.js";
import { AppError } from "../utils/AppError.js";
import { resolveBookingIdParam } from "./bookingResolve.service.js";
import { getStripe, isStripeConfigured } from "../config/stripe.js";
import { aedToMinorUnits } from "./stripeCheckout.service.js";
import {
  calculateGuestRefundAed,
  fullRefundDeadlineIso,
  hoursUntilCheckIn,
} from "./bookingRefundPolicy.service.js";
import { sendRefundInitiatedEmail } from "./refundEmail.service.js";

const REASON_SET = new Set(Object.values(CANCELLATION_REASONS));

function serializeMailError(err) {
  if (!err || typeof err !== "object") {
    return { message: String(err) };
  }
  const any = /** @type {any} */ (err);
  return {
    name: typeof any.name === "string" ? any.name : undefined,
    code: typeof any.code === "string" ? any.code : undefined,
    responseCode: typeof any.responseCode === "number" ? any.responseCode : undefined,
    command: typeof any.command === "string" ? any.command : undefined,
    message: typeof any.message === "string" ? any.message : String(any),
  };
}

/**
 * @param {string} bookingRefOrId
 * @param {bigint} guestId
 */
export async function getGuestCancelPreview(bookingRefOrId, guestId) {
  const pk = await resolveBookingIdParam(bookingRefOrId);
  const booking = await Booking.findByPk(pk, {
    include: [{ model: Property, as: "property", attributes: ["title", "slug", "location"] }],
  });
  if (!booking) {
    throw new AppError("Booking not found", 404);
  }
  if (BigInt(booking.guestId) !== BigInt(guestId)) {
    throw new AppError("Forbidden", 403);
  }

  const plain = booking.get({ plain: true });
  const payment = await Payment.findOne({
    where: { bookingId: booking.id, status: PAYMENT_STATUSES.SUCCEEDED },
  });
  const hasPaid = Boolean(payment);

  const { refundAed, tier } = calculateGuestRefundAed(
    {
      checkIn: plain.checkIn,
      totalAmount: plain.totalAmount,
      createdAt: plain.created_at,
    },
    new Date(),
  );

  const hours = hoursUntilCheckIn(plain.checkIn, new Date());
  const eligibleAed = hasPaid ? Math.min(round2(refundAed), round2(Number(payment?.amount) || 0)) : 0;

  return {
    bookingId: String(plain.bookingRef || plain.id),
    status: plain.status,
    hasPaid,
    refundAmountAed: eligibleAed,
    policyTier: tier,
    hoursUntilCheckIn: Number.isFinite(hours) ? Math.round(hours * 10) / 10 : null,
    fullRefundDeadlineIso: fullRefundDeadlineIso(plain.checkIn),
    canCancel: canGuestCancelStatus(plain.status),
    refundToOriginalCard: eligibleAed > 0,
    message:
      !hasPaid && ["pending_payment", "pending_host"].includes(plain.status)
        ? "You can cancel this booking; no payment was completed."
        : eligibleAed > 0
          ? "Refund will be sent to your original payment method. Refunds typically take 5–10 business days."
          : hasPaid
            ? "Under the current policy, this booking is non-refundable."
            : "",
  };
}

function canGuestCancelStatus(status) {
  return (
    status === BOOKING_STATUSES.PENDING_PAYMENT ||
    status === BOOKING_STATUSES.PENDING_HOST ||
    status === BOOKING_STATUSES.CONFIRMED
  );
}

function round2(n) {
  return Math.round(Number(n) * 100) / 100;
}

/**
 * Guest cancels booking; Stripe refund only when payment succeeded and policy &gt; 0 AED.
 * @param {string} bookingRefOrId
 * @param {bigint} guestId
 * @param {{ reason: string }} input
 */
export async function cancelBookingAsGuest(bookingRefOrId, guestId, input) {
  const reason = typeof input?.reason === "string" ? input.reason.trim() : "";
  if (!REASON_SET.has(reason)) {
    throw new AppError("Invalid cancellation reason.", 400, "VALIDATION_ERROR");
  }

  const pk = await resolveBookingIdParam(bookingRefOrId);

  const booking = await Booking.findByPk(pk, {
    include: [
      { model: Property, as: "property", attributes: ["title", "slug", "location"] },
      { model: User, as: "guest", attributes: ["id", "email", "fullName"], required: false },
    ],
  });
  if (!booking) {
    throw new AppError("Booking not found", 404);
  }
  if (BigInt(booking.guestId) !== BigInt(guestId)) {
    throw new AppError("Forbidden", 403);
  }

  if (booking.status === BOOKING_STATUSES.CANCELLED) {
    throw new AppError("This booking is already cancelled.", 400);
  }

  if (booking.refundStatus === BOOKING_REFUND_STATUS.PROCESSED) {
    throw new AppError("A refund has already been recorded for this booking.", 409);
  }

  const dup = await Refund.findOne({ where: { bookingId: pk } });
  if (dup?.status === REFUND_RECORD_STATUS.PROCESSED) {
    throw new AppError("This booking has already been cancelled / refunded.", 409);
  }

  if (!canGuestCancelStatus(booking.status)) {
    throw new AppError("This booking cannot be cancelled online.", 400);
  }

  const payment = await Payment.findOne({
    where: { bookingId: booking.id, status: PAYMENT_STATUSES.SUCCEEDED },
  });
  const hasPaid = Boolean(payment);

  const calc = calculateGuestRefundAed(
    {
      checkIn: booking.checkIn,
      totalAmount: booking.totalAmount,
      createdAt: booking.created_at,
    },
    new Date(),
  );

  let refundAed = hasPaid ? Math.min(round2(calc.refundAed), round2(Number(payment.amount))) : 0;
  if (!hasPaid) {
    refundAed = 0;
  }

  /** Unpaid: release dates only. */
  if (!hasPaid) {
    await sequelize.transaction(async (transaction) => {
      await booking.update(
        {
          status: BOOKING_STATUSES.CANCELLED,
          cancelledAt: new Date(),
          refundStatus: BOOKING_REFUND_STATUS.NOT_ELIGIBLE,
          refundedAmount: 0,
          guestCancellationReason: reason,
        },
        { transaction },
      );
    });
    const row = await fetchBookingForResponse(booking.id);
    return {
      booking: row,
      refundAmountAed: 0,
      stripeRefundId: null,
      refundInitiated: false,
      message: "Booking cancelled.",
    };
  }

  if (refundAed > 0 && !isStripeConfigured()) {
    throw new AppError("Online refunds are temporarily unavailable. Please contact support.", 503, "STRIPE_NOT_CONFIGURED");
  }

  const paymentMinor = aedToMinorUnits(payment.amount);
  let stripeRefundId = null;
  let refundMinor = 0;

  if (refundAed > 0) {
    refundMinor = Math.min(aedToMinorUnits(refundAed), paymentMinor);
    const pi = await resolveStripePaymentIntentId(payment);
    if (!pi) {
      throw new AppError("Could not resolve payment for refund. Please contact support.", 502);
    }
    const stripe = getStripe();
    const params =
      refundMinor >= paymentMinor ? { payment_intent: pi } : { payment_intent: pi, amount: refundMinor };
    const idempotencyKey = `guest-refund-${String(booking.id)}-${String(payment.id)}`;
    const stripeRefund = await stripe.refunds.create(params, { idempotencyKey });
    stripeRefundId = stripeRefund.id;
  }

  const paymentNextStatus =
    refundAed > 0
      ? refundMinor >= paymentMinor
        ? PAYMENT_STATUSES.REFUNDED_FULL
        : PAYMENT_STATUSES.REFUNDED_PARTIAL
      : null;

  const now = new Date();
  const hours = hoursUntilCheckIn(booking.checkIn, now);

  await sequelize.transaction(async (transaction) => {
    await booking.update(
      {
        status: BOOKING_STATUSES.CANCELLED,
        cancelledAt: now,
        refundStatus: refundAed > 0 ? BOOKING_REFUND_STATUS.PROCESSED : BOOKING_REFUND_STATUS.NOT_ELIGIBLE,
        refundedAmount: refundAed,
        guestCancellationReason: reason,
      },
      { transaction },
    );

    await payment.update(
      {
        ...(paymentNextStatus ? { status: paymentNextStatus } : {}),
        metadata: {
          ...(payment.metadata && typeof payment.metadata === "object" ? payment.metadata : {}),
          guestCancelledAt: now.toISOString(),
        },
      },
      { transaction },
    );

    await Refund.create(
      {
        bookingId: booking.id,
        guestUserId: guestId,
        reason,
        requestedAmount: round2(calc.refundAed),
        approvedAmount: refundAed,
        status: REFUND_RECORD_STATUS.PROCESSED,
        stripeRefundId,
        metadata: {
          policyTier: calc.tier,
          hoursUntilCheckIn: Number.isFinite(hours) ? hours : null,
        },
      },
      { transaction },
    );
  });

  const row = await fetchBookingForResponse(booking.id);

  if (refundAed > 0 && booking.guest?.email) {
    try {
      await sendRefundInitiatedEmail({
        guestEmail: booking.guest.email,
        guestName: booking.guest.fullName || "Guest",
        bookingRef: String(booking.bookingRef || booking.id),
        propertyTitle: booking.property?.title || "Your stay",
        refundAed: String(refundAed),
      });
    } catch (e) {
      console.error("[refund] confirmation email failed", serializeMailError(e));
    }
  }

  return {
    booking: row,
    refundAmountAed: refundAed,
    stripeRefundId,
    refundInitiated: refundAed > 0,
    message:
      refundAed > 0
        ? "Refund initiated successfully. It may take 5–10 business days to appear on your original payment method."
        : "Booking cancelled. No refund applies under the current policy.",
  };
}

async function fetchBookingForResponse(id) {
  return Booking.findByPk(id, {
    include: [{ model: Property, as: "property", attributes: ["slug", "title", "location", "coverImageUrl"] }],
  });
}

/**
 * @param {import("sequelize").Model} payment
 */
async function resolveStripePaymentIntentId(payment) {
  if (payment.stripePaymentIntentId) {
    return payment.stripePaymentIntentId;
  }
  if (!payment.stripeCheckoutSessionId) {
    return null;
  }
  const stripe = getStripe();
  const session = await stripe.checkout.sessions.retrieve(payment.stripeCheckoutSessionId);
  const pi = session.payment_intent;
  if (typeof pi === "string") return pi;
  if (pi && typeof pi === "object" && "id" in pi) return pi.id;
  return null;
}
