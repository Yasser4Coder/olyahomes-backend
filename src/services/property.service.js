import { Op, QueryTypes } from "sequelize";
import { sequelize, Property, PropertyImage, Booking } from "../models/index.js";
import { PROPERTY_STATUSES, BOOKING_STATUSES } from "../config/constants.js";
import { slugifyTitle } from "../utils/slugify.js";
import { normalizeAmenities } from "../utils/normalizeAmenities.js";

/** Bookings that reserve nights on the calendar (exclusive checkout rule). */
export const BLOCKING_BOOKING_STATUSES = [
  BOOKING_STATUSES.PENDING_PAYMENT,
  BOOKING_STATUSES.PENDING_HOST,
  BOOKING_STATUSES.CONFIRMED,
  BOOKING_STATUSES.COMPLETED,
];

/**
 * Property IDs that cannot accept stay [checkIn, checkOut): overlapping nights **or**
 * check-in on another guest's departure day (turnover — not same calendar-day check-in).
 * @param {string} checkIn YYYY-MM-DD
 * @param {string} checkOut YYYY-MM-DD exclusive last night is checkOut-1
 */
export async function getUnavailablePropertyIds(checkIn, checkOut, { transaction } = {}) {
  if (!checkIn || !checkOut || checkIn >= checkOut) return [];
  const rows = await sequelize.query(
    `SELECT DISTINCT property_id AS propertyId FROM bookings
     WHERE status IN (:statuses)
       AND (
         (check_in < :checkOut AND check_out > :checkIn)
         OR check_out = :checkIn
       )`,
    {
      replacements: {
        statuses: BLOCKING_BOOKING_STATUSES,
        checkIn,
        checkOut,
      },
      type: QueryTypes.SELECT,
      transaction,
    },
  );
  return rows.map((r) => String(r.propertyId));
}

/**
 * True if any blocking booking overlaps [checkIn, checkOut), or proposed checkIn falls on
 * another stay's checkout date (departure morning — no same-day new check-in).
 */
export async function hasBookingConflict(propertyId, checkIn, checkOut, { transaction, excludeBookingId } = {}) {
  const base = {
    propertyId,
    status: { [Op.in]: BLOCKING_BOOKING_STATUSES },
  };
  if (excludeBookingId) {
    base.id = { [Op.ne]: excludeBookingId };
  }
  const overlap = await Booking.count({
    where: {
      ...base,
      checkIn: { [Op.lt]: checkOut },
      checkOut: { [Op.gt]: checkIn },
    },
    transaction,
  });
  if (overlap > 0) return true;
  const turnover = await Booking.count({
    where: {
      ...base,
      checkOut: checkIn,
    },
    transaction,
  });
  return turnover > 0;
}

function parseNum(v, fallback) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function parsePage(q) {
  const page = Math.max(1, Math.floor(parseNum(q.page, 1)));
  const pageSize = Math.min(48, Math.max(1, Math.floor(parseNum(q.pageSize, 12))));
  return { page, pageSize, offset: (page - 1) * pageSize };
}

function amenityLiteral(amenity) {
  const s = String(amenity).trim().slice(0, 80);
  if (!/^[a-zA-Z0-9 ,+\-/&]+$/.test(s)) {
    return sequelize.literal("1=0");
  }
  const jsonVal = sequelize.escape(JSON.stringify(s));
  return sequelize.literal(
    `JSON_CONTAINS(COALESCE(properties.amenities, JSON_ARRAY()), ${jsonVal}, '$') = 1`,
  );
}

/**
 * @param {import("express").Request["query"]} q
 * @param {{ publishedOnly?: boolean, ownerId?: bigint|null, excludeIds?: string[] }} scope
 */
export async function listProperties(q, scope = {}) {
  const { page, pageSize, offset } = parsePage(q);
  const where = {};

  if (scope.publishedOnly !== false) {
    where.status = PROPERTY_STATUSES.PUBLISHED;
  }
  if (scope.ownerId != null) {
    where.ownerId = scope.ownerId;
  }

  const city = q.city?.trim();
  if (city) {
    const like = `%${city.replace(/%/g, "\\%").replace(/_/g, "\\_")}%`;
    where[Op.or] = [{ city: { [Op.like]: like } }, { location: { [Op.like]: like } }];
  } else {
    const locHint = q.location?.trim();
    if (locHint) {
      const like = `%${locHint.replace(/%/g, "\\%").replace(/_/g, "\\_")}%`;
      where[Op.and] = [
        ...(where[Op.and] || []),
        { [Op.or]: [{ location: { [Op.like]: like } }, { city: { [Op.like]: like } }] },
      ];
    }
  }

  const minPrice = q.minPrice != null ? parseNum(q.minPrice, NaN) : NaN;
  if (Number.isFinite(minPrice)) {
    where.pricePerNight = { ...where.pricePerNight, [Op.gte]: minPrice };
  }
  const maxPrice = q.maxPrice != null ? parseNum(q.maxPrice, NaN) : NaN;
  if (Number.isFinite(maxPrice)) {
    where.pricePerNight = { ...where.pricePerNight, [Op.lte]: maxPrice };
  }

  const minGuests = parseNum(q.minGuests ?? q.guests, NaN);
  if (Number.isFinite(minGuests) && minGuests > 0) {
    where.maxGuests = { [Op.gte]: minGuests };
  }
  const minBedrooms = parseNum(q.bedrooms ?? q.minBedrooms, NaN);
  if (Number.isFinite(minBedrooms) && minBedrooms > 0) {
    where.bedrooms = { [Op.gte]: minBedrooms };
  }
  const minBaths = parseNum(q.baths ?? q.minBaths, NaN);
  if (Number.isFinite(minBaths) && minBaths > 0) {
    where.baths = { [Op.gte]: minBaths };
  }

  const propertyType = q.propertyType?.trim() || q.type?.trim();
  if (propertyType) {
    where.propertyType = propertyType;
  }

  const search = (q.q || q.query || "").trim();
  if (search) {
    const like = `%${search.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_")}%`;
    where[Op.and] = [
      ...(where[Op.and] || []),
      {
        [Op.or]: [
          { title: { [Op.like]: like } },
          { slug: { [Op.like]: like } },
          { description: { [Op.like]: like } },
          { location: { [Op.like]: like } },
          { city: { [Op.like]: like } },
        ],
      },
    ];
  }

  const rawAmenities = q.amenities;
  const amenityList = typeof rawAmenities === "string" && rawAmenities.trim()
    ? rawAmenities.split(",").map((a) => a.trim()).filter(Boolean).slice(0, 24)
    : [];

  if (amenityList.length) {
    where[Op.and] = [...(where[Op.and] || []), ...amenityList.map((a) => amenityLiteral(a))];
  }

  const checkIn = q.checkIn?.trim();
  const checkOut = q.checkOut?.trim();
  const unavailable = checkIn && checkOut && checkIn < checkOut ? await getUnavailablePropertyIds(checkIn, checkOut) : [];
  const excludeNumeric = [...new Set([...(scope.excludeIds || []), ...unavailable])].filter(Boolean);
  if (excludeNumeric.length) {
    where.id = { [Op.notIn]: excludeNumeric.map((id) => BigInt(id)) };
  }

  const sort = (q.sort || "recommended").toLowerCase().replace(/-/g, "_");
  /** @type {import("sequelize").Order */
  let order = [["publishedAt", "DESC"], ["id", "DESC"]];
  if (sort === "price_asc") order = [["pricePerNight", "ASC"], ["id", "ASC"]];
  if (sort === "price_desc") order = [["pricePerNight", "DESC"], ["id", "DESC"]];
  if (sort === "guests_desc") order = [["maxGuests", "DESC"], ["id", "DESC"]];

  const { rows, count } = await Property.findAndCountAll({
    where,
    distinct: true,
    include: [
      {
        model: PropertyImage,
        as: "images",
        attributes: ["id", "url", "sortOrder"],
        required: false,
        separate: true,
        order: [["sortOrder", "ASC"], ["id", "ASC"]],
      },
    ],
    order,
    limit: pageSize,
    offset,
  });

  return {
    properties: rows,
    page,
    pageSize,
    total: count,
    totalPages: Math.max(1, Math.ceil(count / pageSize)),
  };
}

export async function getFacets() {
  const published = { status: PROPERTY_STATUSES.PUBLISHED };
  const minMaxRows = await sequelize.query(
    `SELECT MIN(price_per_night) AS minPrice, MAX(price_per_night) AS maxPrice FROM properties WHERE status = :st`,
    { replacements: { st: PROPERTY_STATUSES.PUBLISHED }, type: QueryTypes.SELECT },
  );
  const minMax = minMaxRows[0] || {};
  const types = await Property.findAll({
    attributes: ["propertyType"],
    where: published,
    group: ["property_type"],
    raw: true,
  });
  const cities = await Property.findAll({
    attributes: ["city"],
    where: { ...published, city: { [Op.ne]: null, [Op.ne]: "" } },
    group: ["city"],
    raw: true,
  });
  const rows = await Property.findAll({
    attributes: ["amenities"],
    where: published,
    raw: true,
  });
  const amenitySet = new Set();
  for (const r of rows) {
    const arr = normalizeAmenities(r.amenities);
    for (const a of arr) if (typeof a === "string" && a.trim()) amenitySet.add(a.trim());
  }
  return {
    minPrice: minMax?.minPrice != null ? Number(minMax.minPrice) : 0,
    maxPrice: minMax?.maxPrice != null ? Number(minMax.maxPrice) : 1000,
    propertyTypes: types.map((t) => t.propertyType).filter(Boolean).sort(),
    cities: cities.map((c) => c.city).filter(Boolean).sort(),
    amenities: [...amenitySet].sort(),
  };
}

export async function listFeatured(limit = 12) {
  return Property.findAll({
    where: {
      status: PROPERTY_STATUSES.PUBLISHED,
      isFeatured: true,
    },
    include: [
      {
        model: PropertyImage,
        as: "images",
        attributes: ["id", "url", "sortOrder"],
        required: false,
        separate: true,
        order: [["sortOrder", "ASC"], ["id", "ASC"]],
      },
    ],
    order: [
      ["featuredSortOrder", "ASC"],
      ["publishedAt", "DESC"],
    ],
    limit,
  });
}

export async function getPropertyBySlug(slug, { transaction } = {}) {
  return Property.findOne({
    where: { slug, status: PROPERTY_STATUSES.PUBLISHED },
    include: [
      {
        model: PropertyImage,
        as: "images",
        required: false,
        separate: true,
        order: [["sortOrder", "ASC"], ["id", "ASC"]],
      },
    ],
    transaction,
  });
}

export async function getPropertyByIdForOwner(id, ownerId, role) {
  const prop = await Property.findByPk(id, {
    include: [
      {
        model: PropertyImage,
        as: "images",
        required: false,
        separate: true,
        order: [["sortOrder", "ASC"], ["id", "ASC"]],
      },
    ],
  });
  if (!prop) return null;
  if (role === "admin") return prop;
  if (role === "owner" && String(prop.ownerId) === String(ownerId)) return prop;
  return null;
}

export async function ensureUniqueSlug(baseSlug, { excludeId } = {}) {
  let slug = baseSlug;
  let n = 0;
  while (n < 50) {
    const where = { slug };
    if (excludeId) where.id = { [Op.ne]: excludeId };
    const exists = await Property.findOne({ where, attributes: ["id"] });
    if (!exists) return slug;
    n += 1;
    slug = `${baseSlug}-${n}`;
  }
  return `${baseSlug}-${Date.now()}`;
}

/** Used when creating without a cover URL; replaced after POST /properties/:id/cover. */
const DEFAULT_COVER_IMAGE_URL =
  process.env.DEFAULT_PROPERTY_COVER_URL?.trim() ||
  "https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=1400&q=80";

export async function createProperty(payload, ownerId) {
  const base = slugifyTitle(payload.title);
  const slug = await ensureUniqueSlug(base);
  const cover =
    typeof payload.coverImageUrl === "string" && payload.coverImageUrl.trim()
      ? payload.coverImageUrl.trim()
      : DEFAULT_COVER_IMAGE_URL;
  const checkInTimeRaw =
    typeof payload.checkInTime === "string" && payload.checkInTime.trim()
      ? payload.checkInTime.trim().slice(0, 64)
      : "3:00 PM";
  const row = await Property.create({
    ownerId,
    slug,
    title: payload.title,
    location: payload.location,
    city: payload.city || null,
    description: payload.description,
    propertyType: payload.propertyType,
    pricePerNight: payload.pricePerNight,
    maxGuests: payload.maxGuests,
    bedrooms: payload.bedrooms,
    baths: payload.baths,
    amenities: normalizeAmenities(payload.amenities),
    coverImageUrl: cover,
    checkInTime: checkInTimeRaw,
    status: payload.status === PROPERTY_STATUSES.PUBLISHED ? PROPERTY_STATUSES.PUBLISHED : PROPERTY_STATUSES.DRAFT,
    publishedAt: payload.status === PROPERTY_STATUSES.PUBLISHED ? new Date() : null,
  });
  const imgs = Array.isArray(payload.images) ? payload.images : [];
  let order = 0;
  for (const url of imgs) {
    if (typeof url === "string" && url.trim()) {
      await PropertyImage.create({ propertyId: row.id, url: url.trim(), sortOrder: order++ });
    }
  }
  return Property.findByPk(row.id, {
    include: [
      {
        model: PropertyImage,
        as: "images",
        required: false,
        separate: true,
        order: [["sortOrder", "ASC"], ["id", "ASC"]],
      },
    ],
  });
}

export async function updateProperty(id, payload, ownerId, role) {
  const prop = await getPropertyByIdForOwner(id, ownerId, role);
  if (!prop) return null;
  const { replaceImages, images: _images, ...rest } = payload;
  const data = { ...rest };
  delete data.id;
  delete data.ownerId;
  for (const key of Object.keys(data)) {
    if (!Object.prototype.hasOwnProperty.call(Property.rawAttributes, key)) {
      delete data[key];
    }
  }
  if (payload.title) {
    data.slug = await ensureUniqueSlug(slugifyTitle(payload.title), { excludeId: id });
  }
  if (data.status === PROPERTY_STATUSES.PUBLISHED && !prop.publishedAt) {
    data.publishedAt = new Date();
  }
  if (Object.prototype.hasOwnProperty.call(payload, "amenities")) {
    data.amenities = normalizeAmenities(payload.amenities);
  }
  if (Object.prototype.hasOwnProperty.call(payload, "checkInTime")) {
    const t = String(payload.checkInTime ?? "").trim().slice(0, 64);
    data.checkInTime = t || "3:00 PM";
  }
  await prop.update(data);
  if (Array.isArray(replaceImages)) {
    await PropertyImage.destroy({ where: { propertyId: id } });
    let order = 0;
    for (const url of replaceImages) {
      if (typeof url === "string" && url.trim()) {
        await PropertyImage.create({ propertyId: id, url: url.trim(), sortOrder: order++ });
      }
    }
  }
  return getPropertyByIdForOwner(id, ownerId, role);
}

export async function deleteProperty(id, ownerId, role) {
  const prop = await getPropertyByIdForOwner(id, ownerId, role);
  if (!prop) return false;
  await prop.destroy();
  return true;
}

export async function appendPropertyImages(propertyId, urls, ownerId, role) {
  const prop = await getPropertyByIdForOwner(propertyId, ownerId, role);
  if (!prop) return null;
  const maxSort = await PropertyImage.max("sortOrder", { where: { propertyId } });
  let order = Number.isFinite(maxSort) ? maxSort + 1 : 0;
  for (const url of urls) {
    await PropertyImage.create({ propertyId, url, sortOrder: order++ });
  }
  return getPropertyByIdForOwner(propertyId, ownerId, role);
}

/** Removes one gallery row (not the listing cover URL on `properties`). */
export async function deletePropertyImage(propertyId, imageId, ownerId, role) {
  const prop = await getPropertyByIdForOwner(propertyId, ownerId, role);
  if (!prop) return null;
  let idBig;
  try {
    idBig = BigInt(imageId);
  } catch {
    return null;
  }
  const deleted = await PropertyImage.destroy({ where: { id: idBig, propertyId } });
  if (!deleted) return null;
  return getPropertyByIdForOwner(propertyId, ownerId, role);
}

export async function updateFeaturedFields(propertyId, { isFeatured, featuredSortOrder }, ownerId, role) {
  const prop = await getPropertyByIdForOwner(propertyId, ownerId, role);
  if (!prop) return null;
  await prop.update({
    isFeatured: Boolean(isFeatured),
    featuredSortOrder: featuredSortOrder ?? 0,
  });
  return prop;
}
