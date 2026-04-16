import { sequelize } from "../models/index.js";
import { Booking, Payment, Property, User } from "../models/index.js";
import { BOOKING_STATUSES, PAYMENT_STATUSES } from "../config/constants.js";
import { aedToMinorUnits } from "./stripeCheckout.service.js";
import { sendBookingPaidConfirmationEmail } from "./bookingConfirmationEmail.service.js";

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
 * @param {import("stripe").Stripe.Event} event
 */
export async function handleStripeWebhookEvent(event) {
  if (event.type === "checkout.session.completed") {
    await handleCheckoutSessionCompleted(/** @type {import("stripe").Stripe.Checkout.Session} */ (event.data.object), event.id);
  }
}

/**
 * @param {import("stripe").Stripe.Checkout.Session} session
 * @param {string} stripeEventId
 */
async function handleCheckoutSessionCompleted(session, stripeEventId) {
  const sessionId = session.id;
  const pi =
    typeof session.payment_intent === "string"
      ? session.payment_intent
      : session.payment_intent && "id" in session.payment_intent
        ? session.payment_intent.id
        : null;

  const payment = await Payment.findOne({
    where: { stripeCheckoutSessionId: sessionId },
    include: [
      {
        model: Booking,
        as: "booking",
        required: true,
        include: [
          { model: Property, as: "property" },
          { model: User, as: "guest", attributes: ["id", "email", "fullName"] },
        ],
      },
    ],
  });

  if (!payment) {
    console.error("[stripe webhook] no Payment row for session", sessionId);
    return;
  }

  if (payment.status === PAYMENT_STATUSES.SUCCEEDED) {
    return;
  }

  const booking = payment.booking;
  if (!booking) {
    console.error("[stripe webhook] payment missing booking", payment.id);
    return;
  }

  if (session.metadata?.bookingId !== String(booking.id)) {
    console.error("[stripe webhook] metadata bookingId mismatch", session.metadata?.bookingId, booking.id);
    return;
  }

  const cur = String(session.currency || "").toLowerCase();
  if (cur && cur !== String(booking.currency || "aed").toLowerCase()) {
    console.error("[stripe webhook] currency mismatch", cur, booking.currency);
    return;
  }

  const expectedMinor = aedToMinorUnits(booking.totalAmount);
  if (session.amount_total == null || session.amount_total !== expectedMinor) {
    console.error("[stripe webhook] amount mismatch", {
      amount_total: session.amount_total,
      expectedMinor,
      bookingId: booking.id,
    });
    return;
  }

  if (session.payment_status !== "paid") {
    return;
  }

  const prevMeta = payment.metadata && typeof payment.metadata === "object" ? payment.metadata : {};

  await sequelize.transaction(async (transaction) => {
    await payment.update(
      {
        status: PAYMENT_STATUSES.SUCCEEDED,
        stripePaymentIntentId: pi || payment.stripePaymentIntentId,
        metadata: { ...prevMeta, stripeEventId, paidAt: new Date().toISOString() },
      },
      { transaction },
    );

    await booking.update({ status: BOOKING_STATUSES.CONFIRMED }, { transaction });
  });

  try {
    await sendBookingPaidConfirmationEmail({
      booking,
      property: booking.property,
      guest: booking.guest,
    });
  } catch (err) {
    console.error("[stripe webhook] confirmation email failed", serializeMailError(err));
  }
}
