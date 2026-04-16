import { Booking, Property } from "../models/index.js";
import { PROPERTY_STATUSES } from "../config/constants.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { AppError } from "../utils/AppError.js";
import { createBookingTx } from "../services/bookingCreate.service.js";
import {
  cancelBookingAsHost,
  confirmBookingAsHost,
  listBookingsForHost,
} from "../services/bookingHost.service.js";
import { cancelBookingAsGuest, getGuestCancelPreview } from "../services/bookingGuestCancel.service.js";

/** Public booking identifier (opaque code). Falls back to numeric PK only for unmigrated rows. */
function publicBookingId(b) {
  const ref = b.bookingRef != null && String(b.bookingRef).trim() !== "";
  return ref ? String(b.bookingRef) : String(b.id);
}

/**
 * @param {import("sequelize").Model} row
 */
function serializeBooking(row) {
  const b = row.get({ plain: true });
  const p = b.property;
  return {
    id: publicBookingId(b),
    checkIn: b.checkIn,
    checkOut: b.checkOut,
    guestCount: b.guestCount,
    childrenCount: b.childrenCount ?? 0,
    petsAllowed: Boolean(b.petsAllowed),
    status: b.status,
    currency: b.currency,
    totalAmount: b.totalAmount != null ? String(b.totalAmount) : null,
    serviceFee: b.serviceFee != null ? String(b.serviceFee) : null,
    createdAt: b.created_at ? new Date(b.created_at).toISOString() : null,
    refundStatus: b.refundStatus ?? "none",
    refundedAmount: b.refundedAmount != null ? String(b.refundedAmount) : null,
    guestCancellationReason: b.guestCancellationReason ?? null,
    property: p
      ? {
          slug: p.slug,
          title: p.title,
          location: p.location,
          coverImageUrl: p.coverImageUrl,
        }
      : null,
  };
}

/** Owner dashboard — includes guest contact and property id */
function serializeHostBooking(row) {
  const b = row.get({ plain: true });
  const p = b.property;
  const g = b.guest;
  return {
    id: publicBookingId(b),
    checkIn: b.checkIn,
    checkOut: b.checkOut,
    guestCount: b.guestCount,
    childrenCount: b.childrenCount ?? 0,
    petsAllowed: Boolean(b.petsAllowed),
    status: b.status,
    currency: b.currency,
    totalAmount: b.totalAmount != null ? String(b.totalAmount) : null,
    serviceFee: b.serviceFee != null ? String(b.serviceFee) : null,
    cancelledAt: b.cancelledAt,
    property: p
      ? {
          id: String(p.id),
          slug: p.slug,
          title: p.title,
          location: p.location,
          coverImageUrl: p.coverImageUrl,
        }
      : null,
    guest: g
      ? {
          id: String(g.id),
          email: g.email,
          fullName: g.fullName,
        }
      : null,
  };
}

/** Current user's stays (guest bookings), newest check-in first. */
export const listMyBookings = asyncHandler(async (req, res) => {
  const guestId = req.authUser.id;

  const rows = await Booking.findAll({
    where: { guestId },
    include: [
      {
        model: Property,
        as: "property",
        attributes: ["slug", "title", "location", "coverImageUrl"],
        required: false,
      },
    ],
    order: [["check_in", "DESC"]],
  });

  res.json({ bookings: rows.map((r) => serializeBooking(r)) });
});

/** Owner / admin: bookings for owned listings (newest check-in first). */
export const listHostBookings = asyncHandler(async (req, res) => {
  const { bookings, countsByStatus, page, pageSize, total, totalPages } = await listBookingsForHost(
    req.authUser.id,
    req.authUser.role,
    req.query ?? {},
  );
  res.json({
    bookings: bookings.map((r) => serializeHostBooking(r)),
    countsByStatus: countsByStatus ?? {},
    page,
    pageSize,
    total,
    totalPages,
  });
});

/** Owner / admin: cancel a booking — frees dates for new guests (status → cancelled). */
export const cancelBookingAsHostHandler = asyncHandler(async (req, res) => {
  const row = await cancelBookingAsHost(req.params.id, req.authUser.id, req.authUser.role);
  res.json({ booking: serializeHostBooking(row) });
});

/** Owner / admin: confirm a pending booking (status → confirmed). */
export const confirmBookingAsHostHandler = asyncHandler(async (req, res) => {
  const row = await confirmBookingAsHost(req.params.id, req.authUser.id, req.authUser.role);
  res.json({ booking: serializeHostBooking(row) });
});

/** Coerce pets flag from JSON / form quirks (string "true", 1, snake_case bodies). */
function coercePetsAllowed(raw) {
  if (raw === true || raw === 1) return true;
  if (raw === false || raw === 0) return false;
  if (raw == null) return false;
  if (typeof raw === "string") {
    const s = raw.trim().toLowerCase();
    return s === "true" || s === "1" || s === "yes" || s === "on";
  }
  return false;
}

function coerceChildrenCount(raw) {
  if (raw === undefined || raw === null || raw === "") return 0;
  const n = Math.floor(Number(raw));
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

/** Guest creates a stay — system recalculates totals and enforces availability (no double booking). */
export const createMyBooking = asyncHandler(async (req, res) => {
  const body = req.body && typeof req.body === "object" ? req.body : {};
  const {
    propertySlug,
    propertyId,
    checkIn,
    checkOut,
    guestCount,
    guestNotes,
    serviceFee,
  } = body;

  const childrenCountRaw = body.childrenCount ?? body.children_count;
  const petsRaw = body.petsAllowed ?? body.pets_allowed;

  let pid = propertyId != null && propertyId !== "" ? BigInt(propertyId) : null;
  if (!pid && propertySlug) {
    const p = await Property.findOne({
      where: { slug: String(propertySlug), status: PROPERTY_STATUSES.PUBLISHED },
      attributes: ["id"],
    });
    if (!p) {
      throw new AppError("Property not found", 404);
    }
    pid = p.id;
  }
  if (!pid) {
    throw new AppError("Provide propertySlug or propertyId", 400);
  }
  if (!checkIn || !checkOut) {
    throw new AppError("checkIn and checkOut (YYYY-MM-DD) are required", 400);
  }
  const guests = Number(guestCount);
  if (!Number.isFinite(guests) || guests < 1) {
    throw new AppError("guestCount must be at least 1", 400);
  }

  const booking = await createBookingTx({
    propertyId: pid,
    guestId: BigInt(req.authUser.id),
    checkIn: String(checkIn),
    checkOut: String(checkOut),
    guestCount: guests,
    childrenCount: coerceChildrenCount(childrenCountRaw),
    petsAllowed: coercePetsAllowed(petsRaw),
    guestNotes: guestNotes ? String(guestNotes) : null,
    serviceFee: serviceFee != null ? Number(serviceFee) : 0,
  });

  const full = await Booking.findByPk(booking.id, {
    include: [
      {
        model: Property,
        as: "property",
        attributes: ["slug", "title", "location", "coverImageUrl"],
        required: false,
      },
    ],
  });

  res.status(201).json({ booking: serializeBooking(full) });
});

/** Guest: preview cancellation refund (server-calculated; never trust client amount). */
export const previewGuestCancelHandler = asyncHandler(async (req, res) => {
  const raw = req.query?.bookingId ?? req.query?.booking_id;
  if (raw == null || String(raw).trim() === "") {
    throw new AppError("Query bookingId is required", 400);
  }
  const data = await getGuestCancelPreview(String(raw).trim(), BigInt(req.authUser.id));
  res.json(data);
});

/** Guest: cancel booking and optionally trigger Stripe refund. */
export const guestCancelBookingHandler = asyncHandler(async (req, res) => {
  const body = req.body && typeof req.body === "object" ? req.body : {};
  const bookingId = body.bookingId ?? body.booking_id;
  if (bookingId == null || String(bookingId).trim() === "") {
    throw new AppError("bookingId is required", 400);
  }
  const out = await cancelBookingAsGuest(String(bookingId).trim(), BigInt(req.authUser.id), {
    reason: body.reason,
  });
  const bookingRow = out.booking;
  res.json({
    ...out,
    booking: bookingRow ? serializeBooking(bookingRow) : null,
  });
});

