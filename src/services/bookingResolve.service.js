import { Booking } from "../models/index.js";
import { AppError } from "../utils/AppError.js";

/**
 * Resolves route param to internal booking PK. Accepts opaque `bookingRef` or legacy numeric `id`.
 * @param {string|undefined} param
 * @returns {Promise<bigint>}
 */
export async function resolveBookingIdParam(param) {
  const raw = String(param ?? "").trim();
  if (!raw) {
    throw new AppError("Invalid booking id", 400);
  }

  if (/^\d+$/.test(raw)) {
    try {
      const id = BigInt(raw);
      const row = await Booking.findByPk(id, { attributes: ["id"] });
      if (row) {
        return row.id;
      }
    } catch {
      /* fall through */
    }
  }

  const key = raw.toUpperCase();
  const row = await Booking.findOne({
    where: { bookingRef: key },
    attributes: ["id"],
  });
  if (row) {
    return row.id;
  }

  throw new AppError("Booking not found", 404);
}
