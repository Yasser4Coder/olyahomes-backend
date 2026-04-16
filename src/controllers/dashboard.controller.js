import { Op, col, fn } from "sequelize";
import { Booking, ContactMessage, Payment, Property, Refund, User } from "../models/index.js";
import { PROPERTY_STATUSES } from "../config/constants.js";
import { USER_ROLES } from "../config/constants.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { CONTACT_MESSAGE_STATUSES } from "../models/contactMessage.model.js";
import { BOOKING_STATUSES } from "../config/constants.js";

export const getDashboardSummary = asyncHandler(async (req, res) => {
  const role = req.authUser.role;
  const ownerId = req.authUser.id;

  const propertyScope =
    role === USER_ROLES.ADMIN ? {} : { ownerId };

  const publishedScope = { ...propertyScope, status: PROPERTY_STATUSES.PUBLISHED };
  const featuredScope = { ...publishedScope, isFeatured: true };

  const [totalProperties, activeListings, featuredListings] = await Promise.all([
    Property.count({ where: propertyScope }),
    Property.count({ where: publishedScope }),
    Property.count({ where: featuredScope }),
  ]);

  let bookingsCount = 0;
  if (role === USER_ROLES.ADMIN) {
    bookingsCount = await Booking.count();
  } else {
    bookingsCount = await Booking.count({
      include: [
        {
          model: Property,
          as: "property",
          attributes: [],
          where: { ownerId },
          required: true,
        },
      ],
    });
  }

  const pendingBookingStatuses = ["pending_payment", "pending_host"];
  let pendingBookings = 0;
  if (role === USER_ROLES.ADMIN) {
    pendingBookings = await Booking.count({ where: { status: { [Op.in]: pendingBookingStatuses } } });
  } else {
    pendingBookings = await Booking.count({
      where: { status: { [Op.in]: pendingBookingStatuses } },
      include: [
        {
          model: Property,
          as: "property",
          attributes: [],
          where: { ownerId },
          required: true,
        },
      ],
    });
  }

  const [contactMessagesTotal, contactMessagesNew] = await Promise.all([
    ContactMessage.count(),
    ContactMessage.count({ where: { status: CONTACT_MESSAGE_STATUSES.NEW } }),
  ]);

  res.json({
    totalProperties,
    activeListings,
    featuredListings,
    bookingsCount,
    pendingBookings,
    contactMessagesTotal,
    contactMessagesNew,
  });
});

export const listContactMessages = asyncHandler(async (req, res) => {
  const page = Math.max(1, Number.parseInt(String(req.query?.page ?? "1"), 10) || 1);
  const pageSize = Math.min(50, Math.max(1, Number.parseInt(String(req.query?.pageSize ?? "20"), 10) || 20));
  const offset = (page - 1) * pageSize;
  const kind = typeof req.query?.kind === "string" ? req.query.kind.trim() : "";
  const status = typeof req.query?.status === "string" ? req.query.status.trim() : "";
  const qRaw = typeof req.query?.q === "string" ? req.query.q.trim() : "";

  /** @type {import("sequelize").WhereOptions} */
  const baseWhere = {};
  if (kind) baseWhere.kind = kind;

  /** @type {import("sequelize").WhereOptions} */
  const where = { ...baseWhere };
  if (status) where.status = status;

  if (qRaw) {
    const like = `%${qRaw.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_")}%`;
    where[Op.or] = [
      { name: { [Op.like]: like } },
      { email: { [Op.like]: like } },
      { phone: { [Op.like]: like } },
      { company: { [Op.like]: like } },
      { subject: { [Op.like]: like } },
      { bookingRef: { [Op.like]: like } },
      { message: { [Op.like]: like } },
    ];
  }

  const { rows, count } = await ContactMessage.findAndCountAll({
    where,
    order: [["created_at", "DESC"]],
    limit: pageSize,
    offset,
  });

  const [totalAll, grouped] = await Promise.all([
    ContactMessage.count({ where: baseWhere }),
    ContactMessage.findAll({
      attributes: ["status", [fn("COUNT", col("ContactMessage.id")), "count"]],
      where: baseWhere,
      group: ["status"],
      raw: true,
    }),
  ]);

  const byStatus = { new: 0, in_progress: 0, resolved: 0 };
  for (const r of grouped) {
    const st = String(r.status || "");
    byStatus[st] = Number(r.count) || 0;
  }

  const total = typeof count === "number" ? count : count.length;
  res.json({
    stats: {
      total: totalAll,
      byStatus,
    },
    messages: rows.map((r) => {
      const m = r.get({ plain: true });
      return {
        id: String(m.id),
        kind: m.kind,
        status: m.status,
        name: m.name,
        email: m.email,
        phone: m.phone,
        company: m.company,
        subject: m.subject,
        bookingRef: m.booking_ref || null,
        message: m.message,
        createdAt: m.created_at ? new Date(m.created_at).toISOString() : null,
      };
    }),
    page,
    pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  });
});

export const listPayments = asyncHandler(async (req, res) => {
  const role = req.authUser.role;
  const ownerId = req.authUser.id;

  const page = Math.max(1, Number.parseInt(String(req.query?.page ?? "1"), 10) || 1);
  const pageSize = Math.min(50, Math.max(1, Number.parseInt(String(req.query?.pageSize ?? "20"), 10) || 20));
  const offset = (page - 1) * pageSize;
  const status = typeof req.query?.status === "string" ? req.query.status.trim() : "";
  const q = typeof req.query?.q === "string" ? req.query.q.trim() : "";

  /** @type {import("sequelize").WhereOptions} */
  const paymentWhere = {};
  if (status) paymentWhere.status = status;

  /** @type {import("sequelize").Includeable} */
  const bookingInclude = {
    model: Booking,
    as: "booking",
    required: true,
    include: [
      {
        model: Property,
        as: "property",
        required: true,
        attributes: ["id", "title", "slug", "location", "ownerId"],
        ...(role === USER_ROLES.ADMIN ? {} : { where: { ownerId } }),
      },
    ],
  };

  if (q) {
    const like = `%${q.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_")}%`;
    bookingInclude.where = {
      [Op.or]: [{ bookingRef: { [Op.like]: like } }],
    };
  }

  bookingInclude.include.push({
    model: User,
    as: "guest",
    required: false,
    attributes: ["id", "email", "fullName"],
  });

  const { rows, count } = await Payment.findAndCountAll({
    where: paymentWhere,
    include: [bookingInclude],
    order: [["created_at", "DESC"]],
    limit: pageSize,
    offset,
    distinct: true,
  });

  // Stats (ignore status/q filters; scope still applies for owners).
  const statsBookingInclude = {
    model: Booking,
    as: "booking",
    required: true,
    attributes: [],
    include: [
      {
        model: Property,
        as: "property",
        required: true,
        attributes: [],
        ...(role === USER_ROLES.ADMIN ? {} : { where: { ownerId } }),
      },
    ],
  };

  const statsRows = await Payment.findAll({
    attributes: ["id", "status", "amount"],
    include: [
      {
        ...statsBookingInclude,
        attributes: ["id", "refundedAmount"],
        include: [
          {
            model: Property,
            as: "property",
            required: true,
            attributes: [],
            ...(role === USER_ROLES.ADMIN ? {} : { where: { ownerId } }),
          },
          {
            model: Refund,
            as: "refund",
            required: false,
            attributes: ["approvedAmount"],
          },
        ],
      },
    ],
  });

  const stats = {
    succeeded: { count: 0, amount: "0" },
    pendingLike: { count: 0, amount: "0" },
    refunded: { count: 0, amount: "0" },
    failedCanceled: { count: 0, amount: "0" },
  };
  for (const row of statsRows) {
    const p = row.get({ plain: true });
    const st = String(p.status || "");
    const gross = Number(p.amount) || 0;
    const refunded = Number(p.booking?.refund?.approvedAmount ?? p.booking?.refundedAmount ?? 0) || 0;
    const kept = Math.max(0, gross - refunded);

    if (st === "succeeded") {
      stats.succeeded = {
        count: stats.succeeded.count + 1,
        amount: String(Number(stats.succeeded.amount) + gross),
      };
    } else if (st === "pending" || st === "processing") {
      stats.pendingLike = {
        count: stats.pendingLike.count + 1,
        amount: String(Number(stats.pendingLike.amount) + gross),
      };
    } else if (st === "refunded_partial") {
      stats.succeeded = {
        count: stats.succeeded.count + 1,
        amount: String(Number(stats.succeeded.amount) + kept),
      };
      stats.refunded = {
        count: stats.refunded.count + 1,
        amount: String(Number(stats.refunded.amount) + refunded),
      };
    } else if (st === "refunded_full") {
      stats.refunded = {
        count: stats.refunded.count + 1,
        amount: String(Number(stats.refunded.amount) + (refunded || gross)),
      };
    } else if (st === "failed" || st === "canceled") {
      stats.failedCanceled = {
        count: stats.failedCanceled.count + 1,
        amount: String(Number(stats.failedCanceled.amount) + gross),
      };
    }
  }

  const total = typeof count === "number" ? count : count.length;
  res.json({
    payments: rows.map((r) => {
      const p = r.get({ plain: true });
      const b = p.booking;
      const prop = b?.property;
      const guest = b?.guest;
      return {
        id: String(p.id),
        status: p.status,
        amount: p.amount != null ? String(p.amount) : null,
        currency: p.currency,
        stripePaymentIntentId: p.stripePaymentIntentId || null,
        stripeCheckoutSessionId: p.stripeCheckoutSessionId || null,
        createdAt: p.created_at ? new Date(p.created_at).toISOString() : null,
        booking: b
          ? {
              id: String(b.bookingRef || b.id),
              status: b.status,
            }
          : null,
        property: prop
          ? { id: String(prop.id), title: prop.title, slug: prop.slug, location: prop.location }
          : null,
        guest: guest ? { email: guest.email, fullName: guest.fullName } : null,
      };
    }),
    stats,
    page,
    pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  });
});

export const listUsers = asyncHandler(async (req, res) => {
  const page = Math.max(1, Number.parseInt(String(req.query?.page ?? "1"), 10) || 1);
  const pageSize = Math.min(50, Math.max(1, Number.parseInt(String(req.query?.pageSize ?? "20"), 10) || 20));
  const offset = (page - 1) * pageSize;
  const q = typeof req.query?.q === "string" ? req.query.q.trim() : "";

  /** @type {import("sequelize").WhereOptions} */
  const where = {};
  if (q) {
    const like = `%${q.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_")}%`;
    where[Op.or] = [{ email: { [Op.like]: like } }, { fullName: { [Op.like]: like } }];
  }

  const { rows, count } = await User.findAndCountAll({
    where,
    order: [["created_at", "DESC"]],
    limit: pageSize,
    offset,
  });

  const total = typeof count === "number" ? count : count.length;
  res.json({
    users: rows.map((r) => {
      const u = r.get({ plain: true });
      return {
        id: String(u.id),
        email: u.email,
        fullName: u.full_name || u.fullName,
        role: u.role,
        createdAt: u.created_at ? new Date(u.created_at).toISOString() : null,
      };
    }),
    page,
    pageSize,
    total,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  });
});

export const updateUserRole = asyncHandler(async (req, res) => {
  const actorRole = req.authUser.role;
  const actorId = BigInt(req.authUser.id);
  const userId = BigInt(req.params.userId);
  const nextRole = typeof req.body?.role === "string" ? req.body.role.trim() : "";

  if (!Object.values(USER_ROLES).includes(nextRole)) {
    return res.status(400).json({ error: true, message: "Invalid role" });
  }
  if (actorId === userId) {
    return res.status(400).json({ error: true, message: "You cannot change your own role." });
  }

  const target = await User.findByPk(userId);
  if (!target) {
    return res.status(404).json({ error: true, message: "User not found" });
  }

  // Owners can only promote/demote between client <-> owner.
  // Admins can change any non-self role, but we prevent removing admin from another admin unless admin does it (still allowed).
  if (actorRole === USER_ROLES.OWNER) {
    if (nextRole === USER_ROLES.ADMIN) {
      return res.status(403).json({ error: true, message: "Forbidden" });
    }
    if (target.role === USER_ROLES.ADMIN) {
      return res.status(403).json({ error: true, message: "Forbidden" });
    }
  }

  await target.update({ role: nextRole });
  const u = target.get({ plain: true });
  res.json({
    user: {
      id: String(u.id),
      email: u.email,
      fullName: u.full_name || u.fullName,
      role: u.role,
      createdAt: u.created_at ? new Date(u.created_at).toISOString() : null,
    },
  });
});

export const getDashboardOverview = asyncHandler(async (req, res) => {
  const role = req.authUser.role;
  const ownerId = req.authUser.id;

  const start30 = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const start7 = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

  const propertyScope = role === USER_ROLES.ADMIN ? {} : { ownerId };

  /** @type {import("sequelize").Includeable} */
  const propertyIncludeRequired = {
    model: Property,
    as: "property",
    required: true,
    attributes: ["id", "title", "slug", "location", "ownerId"],
    ...(role === USER_ROLES.ADMIN ? {} : { where: { ownerId } }),
  };

  // Recent bookings (scoped for owners).
  const recentBookingsRows = await Booking.findAll({
    include: [
      propertyIncludeRequired,
      { model: User, as: "guest", required: false, attributes: ["email", "fullName"] },
    ],
    order: [["created_at", "DESC"]],
    limit: 10,
  });

  const recentBookings = recentBookingsRows.map((r) => {
    const b = r.get({ plain: true });
    return {
      id: String(b.bookingRef || b.id),
      status: b.status,
      totalAmount: b.totalAmount != null ? String(b.totalAmount) : null,
      currency: b.currency,
      checkIn: b.checkIn,
      checkOut: b.checkOut,
      guest: b.guest ? { fullName: b.guest.fullName, email: b.guest.email } : null,
      property: b.property ? { title: b.property.title, slug: b.property.slug, location: b.property.location } : null,
      createdAt: b.created_at ? new Date(b.created_at).toISOString() : null,
    };
  });

  // Booking volume last 7 days (by created_at).
  const bookingVolumeGrouped = await Booking.findAll({
    attributes: [[fn("DATE", col("Booking.created_at")), "day"], [fn("COUNT", col("Booking.id")), "count"]],
    include: [propertyIncludeRequired],
    where: { created_at: { [Op.gte]: start7 } },
    group: [fn("DATE", col("Booking.created_at"))],
    order: [[fn("DATE", col("Booking.created_at")), "ASC"]],
    raw: true,
  });

  // Fill missing days with 0
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(Date.now() - i * 24 * 60 * 60 * 1000);
    const key = d.toISOString().slice(0, 10);
    days.push({ day: key, count: 0 });
  }
  const map = new Map(days.map((d) => [d.day, d]));
  for (const r of bookingVolumeGrouped) {
    const key = String(r.day);
    if (map.has(key)) map.get(key).count = Number(r.count) || 0;
  }
  const bookingVolume7d = days;

  // Payment outcomes last 30 days (scoped for owners).
  /** @type {import("sequelize").Includeable} */
  const payScopeInclude = {
    model: Booking,
    as: "booking",
    required: true,
    attributes: [],
    include: [
      {
        model: Property,
        as: "property",
        required: true,
        attributes: [],
        ...(role === USER_ROLES.ADMIN ? {} : { where: { ownerId } }),
      },
    ],
  };

  const paymentGrouped = await Payment.findAll({
    attributes: ["status", [fn("COUNT", col("Payment.id")), "count"]],
    include: [payScopeInclude],
    where: { created_at: { [Op.gte]: start30 } },
    group: ["status"],
    raw: true,
  });

  let totalPay = 0;
  const byStatus = {};
  for (const r of paymentGrouped) {
    const c = Number(r.count) || 0;
    totalPay += c;
    byStatus[String(r.status || "")] = c;
  }
  const pct = (n) => (totalPay ? Math.round((n / totalPay) * 100) : 0);
  const paymentOutcomes30d = [
    { label: "Succeeded", pct: pct(byStatus.succeeded || 0), tone: "bg-primary" },
    { label: "Pending", pct: pct((byStatus.pending || 0) + (byStatus.processing || 0)), tone: "bg-secondary/70" },
    {
      label: "Failed / refunded",
      pct: pct((byStatus.failed || 0) + (byStatus.canceled || 0) + (byStatus.refunded_partial || 0) + (byStatus.refunded_full || 0)),
      tone: "bg-foreground/20",
    },
  ];

  // KPI cards (30d).
  const bookingScope30 = {
    include: [propertyIncludeRequired],
    where: { created_at: { [Op.gte]: start30 } },
  };

  const [bookings30d, confirmed30d] = await Promise.all([
    Booking.count(bookingScope30),
    Booking.count({
      include: [propertyIncludeRequired],
      where: { created_at: { [Op.gte]: start30 }, status: { [Op.in]: [BOOKING_STATUSES.CONFIRMED, BOOKING_STATUSES.COMPLETED] } },
    }),
  ]);

  const grossRows = await Payment.findAll({
    attributes: ["status", "amount"],
    include: [
      {
        ...payScopeInclude,
        attributes: ["refundedAmount"],
        include: [
          {
            model: Property,
            as: "property",
            required: true,
            attributes: [],
            ...(role === USER_ROLES.ADMIN ? {} : { where: { ownerId } }),
          },
          {
            model: Refund,
            as: "refund",
            required: false,
            attributes: ["approvedAmount"],
          },
        ],
      },
    ],
    where: {
      created_at: { [Op.gte]: start30 },
      status: { [Op.in]: ["succeeded", "refunded_partial"] },
    },
  });
  const gross30d = String(
    grossRows.reduce((sum, row) => {
      const p = row.get({ plain: true });
      const gross = Number(p.amount) || 0;
      if (p.status === "succeeded") return sum + gross;
      const refunded = Number(p.booking?.refund?.approvedAmount ?? p.booking?.refundedAmount ?? 0) || 0;
      return sum + Math.max(0, gross - refunded);
    }, 0),
  );

  const activeListings = await Property.count({ where: { ...propertyScope, status: PROPERTY_STATUSES.PUBLISHED } });

  res.json({
    kpis: {
      bookings30d,
      confirmed30d,
      gross30d,
      activeListings,
    },
    bookingVolume7d,
    paymentOutcomes30d,
    recentBookings,
  });
});
