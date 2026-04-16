import { isStripeConfigured } from "../config/stripe.js";
import { createCheckoutSessionForBooking, getCheckoutSessionStatusForGuest } from "../services/stripeCheckout.service.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { AppError } from "../utils/AppError.js";
import { resolveBookingIdParam } from "../services/bookingResolve.service.js";
import { Booking, Payment, Property, User } from "../models/index.js";
import { BOOKING_STATUSES, PAYMENT_STATUSES } from "../config/constants.js";
import { buildBookingPaymentReceiptPdf } from "../services/bookingReceiptPdf.service.js";

/** Start Stripe Checkout — amount comes only from the booking row in the database. */
export const createCheckoutSession = asyncHandler(async (req, res) => {
  if (!isStripeConfigured()) {
    throw new AppError("Online payments are not configured.", 503, "STRIPE_NOT_CONFIGURED");
  }
  const bookingId = req.body?.bookingId;
  if (bookingId == null || String(bookingId).trim() === "") {
    throw new AppError("bookingId is required.", 400);
  }
  const { url, sessionId } = await createCheckoutSessionForBooking(req.authUser.id, String(bookingId).trim());
  res.json({ url, sessionId });
});

/** Poll after redirect — verifies session with Stripe server-side; never trust the success URL alone. */
export const checkoutSessionStatus = asyncHandler(async (req, res) => {
  if (!isStripeConfigured()) {
    throw new AppError("Online payments are not configured.", 503, "STRIPE_NOT_CONFIGURED");
  }
  const sessionId = req.query?.session_id;
  if (sessionId == null || String(sessionId).trim() === "") {
    throw new AppError("session_id is required.", 400);
  }
  const payload = await getCheckoutSessionStatusForGuest(req.authUser.id, String(sessionId).trim());
  res.json(payload);
});

/** Download booking payment receipt PDF (guest-only, confirmed + succeeded payment). */
export const downloadReceiptPdf = asyncHandler(async (req, res) => {
  const bookingId = req.params?.bookingId;
  if (!bookingId) {
    throw new AppError("bookingId is required.", 400);
  }
  const bookingPk = await resolveBookingIdParam(String(bookingId));

  const booking = await Booking.findByPk(bookingPk, {
    include: [
      { model: Property, as: "property", required: false },
      { model: User, as: "guest", attributes: ["id", "email", "fullName"], required: false },
      { model: Payment, as: "payments", required: false },
    ],
  });
  if (!booking) {
    throw new AppError("Booking not found", 404);
  }
  if (BigInt(booking.guestId) !== BigInt(req.authUser.id)) {
    throw new AppError("Forbidden", 403);
  }
  if (booking.status !== BOOKING_STATUSES.CONFIRMED && booking.status !== BOOKING_STATUSES.COMPLETED) {
    throw new AppError("Receipt is available after payment confirmation.", 400);
  }

  const paid = await Payment.findOne({
    where: { bookingId: booking.id, status: PAYMENT_STATUSES.SUCCEEDED },
    attributes: ["id"],
  });
  if (!paid) {
    throw new AppError("Receipt is not available yet.", 400);
  }

  const to = booking.guest?.email || req.authUser.email || "";
  const guestName = booking.guest?.fullName || (to ? to.split("@")[0] : "Guest");

  const pdf = await buildBookingPaymentReceiptPdf({
    bookingRef: String(booking.bookingRef),
    propertyName: booking.property?.title || "Your stay",
    propertyAddress: booking.property?.location || "See listing for address details.",
    checkIn: String(booking.checkIn),
    checkOut: String(booking.checkOut),
    totalAmount: booking.totalAmount != null ? String(booking.totalAmount) : "0",
    guestName,
    guestEmail: to,
    issuedAtIso: new Date().toISOString(),
    paymentProvider: "Stripe",
  });

  const filename = `Olya-Receipt-${booking.bookingRef}.pdf`;
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  res.send(pdf);
});
