import { sequelize, Booking, Property } from "../models/index.js";
import { BOOKING_STATUSES, PROPERTY_STATUSES } from "../config/constants.js";
import { hasBookingConflict } from "./property.service.js";
import { AppError } from "../utils/AppError.js";
import { generateBookingRef } from "../utils/bookingReference.js";

/**
 * @param {import("sequelize").Transaction} transaction
 */
async function allocateUniqueBookingRef(transaction) {
  for (let i = 0; i < 32; i++) {
    const bookingRef = generateBookingRef();
    const exists = await Booking.findOne({
      where: { bookingRef },
      attributes: ["id"],
      transaction,
    });
    if (!exists) {
      return bookingRef;
    }
  }
  throw new AppError("Could not assign booking reference", 500);
}

function coerceNonNegInt(v) {
  if (v === undefined || v === null || v === "") return 0;
  const n = Math.floor(Number(v));
  if (!Number.isFinite(n) || n < 0) return 0;
  return n;
}

/** Match controller coercion so createBookingTx is safe if called with string/body quirks. */
function coercePetsFlag(v) {
  if (v === true || v === 1) return true;
  if (v === false || v === 0) return false;
  if (v == null) return false;
  if (typeof v === "string") {
    const s = v.trim().toLowerCase();
    return s === "true" || s === "1" || s === "yes" || s === "on";
  }
  return false;
}

function nightsBetween(checkIn, checkOut) {
  const a = new Date(`${checkIn}T12:00:00Z`).getTime();
  const b = new Date(`${checkOut}T12:00:00Z`).getTime();
  return Math.round((b - a) / 86400000);
}

/**
 * Creates a booking with row lock on property to avoid double booking.
 */
export async function createBookingTx({
  propertyId,
  guestId,
  checkIn,
  checkOut,
  guestCount,
  childrenCount = 0,
  petsAllowed = false,
  guestNotes,
  serviceFee = 0,
}) {
  const nights = nightsBetween(checkIn, checkOut);
  if (nights < 1) {
    throw new AppError("Check-out must be after check-in", 400);
  }

  const kids = coerceNonNegInt(childrenCount);
  const pets = coercePetsFlag(petsAllowed);

  return sequelize.transaction(async (transaction) => {
    const prop = await Property.findByPk(propertyId, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (!prop || prop.status !== PROPERTY_STATUSES.PUBLISHED) {
      throw new AppError("Property not found or not published", 404);
    }
    if (guestCount > prop.maxGuests) {
      throw new AppError("Guest count exceeds property capacity", 400);
    }
    if (kids > guestCount) {
      throw new AppError("Children count cannot exceed total guests", 400);
    }

    const conflict = await hasBookingConflict(propertyId, checkIn, checkOut, { transaction });
    if (conflict) {
      throw new AppError("Those dates are not available. Please choose different dates.", 409, "DATES_UNAVAILABLE");
    }

    const nightly = Number(prop.pricePerNight);
    const stayTotal = nightly * nights;
    const fee = Number(serviceFee) || 0;

    const bookingRef = await allocateUniqueBookingRef(transaction);

    const booking = await Booking.create(
      {
        bookingRef,
        propertyId,
        guestId,
        checkIn,
        checkOut,
        guestCount,
        childrenCount: kids,
        petsAllowed: pets,
        status: BOOKING_STATUSES.PENDING_PAYMENT,
        currency: "AED",
        totalAmount: stayTotal + fee,
        serviceFee: fee,
        guestNotes: guestNotes || null,
      },
      { transaction, omitNull: false },
    );

    return booking;
  });
}
