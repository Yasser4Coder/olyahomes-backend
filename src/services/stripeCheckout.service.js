import { env, isProduction } from "../config/env.js";
import { getStripe } from "../config/stripe.js";
import { Booking, Payment, Property, User } from "../models/index.js";
import { BOOKING_STATUSES, PAYMENT_STATUSES } from "../config/constants.js";
import { AppError } from "../utils/AppError.js";
import { resolveBookingIdParam } from "./bookingResolve.service.js";

/**
 * AED → smallest currency unit (fils, 2 decimals).
 * @param {string|number} amountDecimal
 */
export function aedToMinorUnits(amountDecimal) {
  const n = Number(amountDecimal);
  if (!Number.isFinite(n) || n < 0) {
    throw new AppError("Invalid amount", 400);
  }
  return Math.round(n * 100);
}

/**
 * Creates a Stripe Checkout Session for an existing booking (amount from DB only).
 * @param {bigint|string} authGuestId
 * @param {string} bookingRefOrId
 * @returns {Promise<{ url: string; sessionId: string }>}
 */
export async function createCheckoutSessionForBooking(authGuestId, bookingRefOrId) {
  const bookingPk = await resolveBookingIdParam(bookingRefOrId);

  const booking = await Booking.findByPk(bookingPk, {
    include: [
      { model: Property, as: "property", required: true },
      { model: User, as: "guest", attributes: ["id", "email", "fullName"], required: false },
    ],
  });

  if (!booking) {
    throw new AppError("Booking not found", 404);
  }

  if (BigInt(booking.guestId) !== BigInt(authGuestId)) {
    throw new AppError("Forbidden", 403);
  }

  if (booking.status !== BOOKING_STATUSES.PENDING_PAYMENT) {
    throw new AppError("This booking is not awaiting payment.", 400);
  }

  const paid = await Payment.findOne({
    where: { bookingId: booking.id, status: PAYMENT_STATUSES.SUCCEEDED },
  });
  if (paid) {
    throw new AppError("This booking is already paid.", 400);
  }

  const unitMinor = aedToMinorUnits(booking.totalAmount);
  if (unitMinor < 50) {
    throw new AppError("Amount is too small to process.", 400);
  }

  const prop = booking.property;
  const base = env.publicSiteBaseUrl || env.frontendBaseUrl.replace(/\/$/, "");
  const successUrl = `${base}/bookings/pay-success/?session_id={CHECKOUT_SESSION_ID}`;
  const cancelUrl = `${base}/bookings/pay-cancelled/`;

  const stripe = getStripe();

  const stalePending = await Payment.findAll({
    where: { bookingId: booking.id, status: PAYMENT_STATUSES.PENDING },
    attributes: ["id", "stripeCheckoutSessionId"],
  });
  for (const row of stalePending) {
    const sid = row.stripeCheckoutSessionId;
    if (!sid) continue;
    try {
      await stripe.checkout.sessions.expire(sid);
    } catch {
      /* already completed, expired, or not expirable */
    }
  }

  await Payment.destroy({
    where: {
      bookingId: booking.id,
      status: PAYMENT_STATUSES.PENDING,
    },
  });

  let session;
  try {
    session = await stripe.checkout.sessions.create({
      mode: "payment",
      payment_method_types: ["card"],
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: String(booking.currency || "aed").toLowerCase(),
            unit_amount: unitMinor,
            product_data: {
              name: `${prop.title} — stay`,
              description: `Check-in ${booking.checkIn} · Check-out ${booking.checkOut} · Ref ${booking.bookingRef}`,
            },
          },
        },
      ],
      customer_email: booking.guest?.email || undefined,
      client_reference_id: String(booking.bookingRef),
      metadata: {
        bookingId: String(booking.id),
        bookingRef: String(booking.bookingRef),
        guestId: String(booking.guestId),
      },
      success_url: successUrl,
      cancel_url: cancelUrl,
    });
  } catch (err) {
    const any = /** @type {any} */ (err);
    const stripeType = typeof any?.type === "string" ? any.type : null;
    const stripeCode = typeof any?.code === "string" ? any.code : null;
    const stripeParam = typeof any?.param === "string" ? any.param : null;
    console.error("[checkout-session] Stripe checkout.sessions.create failed", {
      type: stripeType,
      code: stripeCode,
      param: stripeParam,
      message: any?.message,
    });
    throw new AppError(
      isProduction
        ? "Could not start payment. Check Stripe / currency (AED) in your account, or try again shortly."
        : String(any?.message || "Stripe error"),
      502,
      "STRIPE_CHECKOUT_FAILED",
      isProduction
        ? { type: stripeType, code: stripeCode }
        : { type: stripeType, code: stripeCode, param: stripeParam, raw: any?.message },
    );
  }

  if (!session.url || !session.id) {
    throw new AppError("Could not start checkout session.", 502);
  }

  await Payment.create({
    bookingId: booking.id,
    amount: booking.totalAmount,
    currency: String(booking.currency || "AED").toUpperCase().slice(0, 3),
    status: PAYMENT_STATUSES.PENDING,
    stripeCheckoutSessionId: session.id,
    metadata: { flow: "checkout" },
  });

  return { url: session.url, sessionId: session.id };
}

/**
 * For success page: verify session belongs to caller and return booking/payment state.
 * @param {bigint|string} authGuestId
 * @param {string} sessionId
 */
export async function getCheckoutSessionStatusForGuest(authGuestId, sessionId) {
  const sid = String(sessionId || "").trim();
  if (!sid) {
    throw new AppError("session_id is required", 400);
  }

  const stripe = getStripe();
  const session = await stripe.checkout.sessions.retrieve(sid);

  const bookingIdMeta = session.metadata?.bookingId;
  if (!bookingIdMeta) {
    throw new AppError("Invalid session", 400);
  }

  let bookingPk;
  try {
    bookingPk = BigInt(bookingIdMeta);
  } catch {
    throw new AppError("Invalid session", 400);
  }

  const booking = await Booking.findByPk(bookingPk, {
    include: [{ model: Property, as: "property", attributes: ["title", "slug", "location"] }],
  });
  if (!booking) {
    throw new AppError("Booking not found", 404);
  }
  if (BigInt(booking.guestId) !== BigInt(authGuestId)) {
    throw new AppError("Forbidden", 403);
  }

  return {
    stripePaymentStatus: session.payment_status,
    bookingStatus: booking.status,
    booking: {
      id: String(booking.bookingRef),
      checkIn: booking.checkIn,
      checkOut: booking.checkOut,
      totalAmount: booking.totalAmount != null ? String(booking.totalAmount) : null,
      currency: booking.currency,
      propertyTitle: booking.property?.title ?? null,
    },
  };
}
