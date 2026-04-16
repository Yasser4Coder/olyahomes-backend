import { Op, col, fn } from "sequelize";
import { Booking, Property, User } from "../models/index.js";
import { BOOKING_STATUSES, USER_ROLES } from "../config/constants.js";
import { AppError } from "../utils/AppError.js";
import { resolveBookingIdParam } from "./bookingResolve.service.js";

/** Statuses the host may cancel to free the calendar (not completed stays). */
const HOST_CANCELLABLE_STATUSES = [
  BOOKING_STATUSES.PENDING_PAYMENT,
  BOOKING_STATUSES.PENDING_HOST,
  BOOKING_STATUSES.CONFIRMED,
];

/** Host may mark these as confirmed (e.g. after verifying payment / dates). */
const HOST_CONFIRMABLE_STATUSES = [BOOKING_STATUSES.PENDING_PAYMENT, BOOKING_STATUSES.PENDING_HOST];

function escapeLikeSegment(s) {
  return String(s).replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_");
}

/**
 * @param {Record<string, unknown>} query
 */
function parseHostListQuery(query) {
  const page = Math.max(1, Number.parseInt(String(query.page ?? "1"), 10) || 1);
  const rawSize = Number.parseInt(String(query.pageSize ?? "20"), 10);
  const pageSize = Math.min(50, Math.max(1, Number.isFinite(rawSize) ? rawSize : 20));
  const q = typeof query.q === "string" ? query.q.trim() : "";
  return { page, pageSize, offset: (page - 1) * pageSize, q };
}

/**
 * Bookings for properties owned by this user (or all properties if admin).
 * Optional `q` searches public booking ref, legacy numeric id, guest email, or guest name. Paginated.
 * @param {bigint|string} ownerId
 * @param {string} role
 * @param {Record<string, unknown>} [query]
 */
export async function listBookingsForHost(ownerId, role, query = {}) {
  const { page, pageSize, offset, q } = parseHostListQuery(query);

  /** @type {import("sequelize").Includeable} */
  const propertyInclude = {
    model: Property,
    as: "property",
    attributes: ["id", "slug", "title", "location", "coverImageUrl", "ownerId"],
    required: true,
  };
  if (role !== USER_ROLES.ADMIN) {
    propertyInclude.where = { ownerId: BigInt(ownerId) };
  }

  /** @type {import("sequelize").Includeable} */
  const guestInclude = {
    model: User,
    as: "guest",
    attributes: ["id", "email", "fullName"],
    required: true,
  };

  /** @type {import("sequelize").WhereOptions} */
  const bookingWhere = {};
  if (q) {
    const like = `%${escapeLikeSegment(q)}%`;
    const or = [
      { "$guest.email$": { [Op.like]: like } },
      { "$guest.full_name$": { [Op.like]: like } },
      { bookingRef: { [Op.like]: like } },
    ];
    if (/^\d+$/.test(q)) {
      try {
        or.unshift({ id: BigInt(q) });
      } catch {
        /* ignore */
      }
    }
    bookingWhere[Op.or] = or;
  }

  const { rows, count } = await Booking.findAndCountAll({
    where: bookingWhere,
    include: [
      propertyInclude,
      guestInclude,
    ],
    order: [["check_in", "DESC"]],
    limit: pageSize,
    offset,
    distinct: true,
  });

  const grouped = await Booking.findAll({
    attributes: ["status", [fn("COUNT", col("Booking.id")), "count"]],
    where: bookingWhere,
    include: [propertyInclude, guestInclude],
    group: ["status"],
    raw: true,
  });

  const countsByStatus = {};
  for (const r of grouped) {
    countsByStatus[String(r.status)] = Number(r.count) || 0;
  }

  const total = typeof count === "number" ? count : count.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return {
    bookings: rows,
    countsByStatus,
    page,
    pageSize,
    total,
    totalPages,
  };
}

/**
 * Owner (or admin) cancels a booking — status becomes `cancelled` so nights are no longer blocked.
 */
export async function cancelBookingAsHost(bookingId, ownerId, role) {
  const idBig = await resolveBookingIdParam(bookingId);

  const booking = await Booking.findByPk(idBig, {
    include: [
      {
        model: Property,
        as: "property",
        attributes: ["id", "ownerId", "slug", "title"],
        required: true,
      },
    ],
  });

  if (!booking) {
    throw new AppError("Booking not found", 404);
  }

  const prop = booking.property;
  if (role !== USER_ROLES.ADMIN && BigInt(prop.ownerId) !== BigInt(ownerId)) {
    throw new AppError("Forbidden", 403);
  }

  if (!HOST_CANCELLABLE_STATUSES.includes(booking.status)) {
    throw new AppError(
      "Only pending or confirmed bookings can be cancelled. Completed or cancelled stays can’t be changed here.",
      400,
    );
  }

  await booking.update({
    status: BOOKING_STATUSES.CANCELLED,
    cancelledAt: new Date(),
  });

  return Booking.findByPk(idBig, {
    include: [
      {
        model: Property,
        as: "property",
        attributes: ["slug", "title", "location", "coverImageUrl"],
        required: false,
      },
      {
        model: User,
        as: "guest",
        attributes: ["id", "email", "fullName"],
        required: false,
      },
    ],
  });
}

/**
 * Owner (or admin) confirms a booking — status becomes `confirmed`.
 */
export async function confirmBookingAsHost(bookingId, ownerId, role) {
  const idBig = await resolveBookingIdParam(bookingId);

  const booking = await Booking.findByPk(idBig, {
    include: [
      {
        model: Property,
        as: "property",
        attributes: ["id", "ownerId", "slug", "title"],
        required: true,
      },
    ],
  });

  if (!booking) {
    throw new AppError("Booking not found", 404);
  }

  const prop = booking.property;
  if (role !== USER_ROLES.ADMIN && BigInt(prop.ownerId) !== BigInt(ownerId)) {
    throw new AppError("Forbidden", 403);
  }

  if (!HOST_CONFIRMABLE_STATUSES.includes(booking.status)) {
    throw new AppError(
      "Only pending payment or pending host bookings can be confirmed.",
      400,
    );
  }

  await booking.update({
    status: BOOKING_STATUSES.CONFIRMED,
  });

  return Booking.findByPk(idBig, {
    include: [
      {
        model: Property,
        as: "property",
        attributes: ["slug", "title", "location", "coverImageUrl"],
        required: false,
      },
      {
        model: User,
        as: "guest",
        attributes: ["id", "email", "fullName"],
        required: false,
      },
    ],
  });
}
