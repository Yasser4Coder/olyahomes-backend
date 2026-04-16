import { Op } from "sequelize";
import { Favorite } from "../models/index.js";
import { USER_ROLES } from "../config/constants.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { AppError } from "../utils/AppError.js";
import {
  appendPropertyImages,
  createProperty,
  deleteProperty,
  deletePropertyImage,
  getFacets,
  getPropertyBySlug,
  getPropertyByIdForOwner,
  listFeatured,
  listProperties,
  updateFeaturedFields,
  updateProperty,
} from "../services/property.service.js";
import { listBlockedRangesForProperty } from "../services/propertyAvailability.service.js";
import { normalizeAmenities } from "../utils/normalizeAmenities.js";

function serializeProperty(row, { isFavorite, galleryWithIds } = {}) {
  const j = row.get ? row.get({ plain: true }) : row;
  const raw = j.images || [];
  const imgs = raw.map((i) => (typeof i === "object" ? i.url : i)).filter(Boolean);
  const base = {
    id: String(j.id),
    slug: j.slug,
    title: j.title,
    location: j.location,
    city: j.city || null,
    description: j.description,
    type: j.propertyType,
    propertyType: j.propertyType,
    pricePerNight: Number(j.pricePerNight),
    guests: j.maxGuests,
    maxGuests: j.maxGuests,
    bedrooms: j.bedrooms,
    baths: j.baths,
    amenities: normalizeAmenities(j.amenities),
    coverImage: j.coverImageUrl,
    coverImageUrl: j.coverImageUrl,
    images: imgs.length ? imgs : [j.coverImageUrl],
    status: j.status,
    isFeatured: Boolean(j.isFeatured),
    featuredSortOrder: j.featuredSortOrder ?? 0,
    checkInTime: j.checkInTime != null && String(j.checkInTime).trim() ? String(j.checkInTime).trim() : "3:00 PM",
    isFavorite: Boolean(isFavorite),
  };
  if (galleryWithIds) {
    base.galleryWithIds = raw
      .filter((i) => i && typeof i === "object" && i.id != null && i.url)
      .map((i) => ({ id: String(i.id), url: i.url }));
  }
  return base;
}

async function withFavoriteFlags(rows, userId) {
  if (!userId || !rows.length) {
    return rows.map((r) => serializeProperty(r, { isFavorite: false }));
  }
  const ids = rows.map((r) => r.id);
  const favs = await Favorite.findAll({
    where: { userId, propertyId: { [Op.in]: ids } },
    attributes: ["propertyId"],
    raw: true,
  });
  const set = new Set(favs.map((f) => String(f.propertyId)));
  return rows.map((r) => serializeProperty(r, { isFavorite: set.has(String(r.id)) }));
}

function normalizeListQuery(req) {
  const q = { ...req.query };
  const adults = Number(q.adults) || 0;
  const children = Number(q.children) || 0;
  if (adults + children > 0 && q.minGuests == null && q.guests == null) {
    q.minGuests = String(adults + children);
  }
  if (q.location && !q.city && !q.q && !q.query) {
    q.q = q.location;
  }
  return q;
}

export const listPublicProperties = asyncHandler(async (req, res) => {
  const q = normalizeListQuery(req);
  const result = await listProperties(q, { publishedOnly: true });
  const userId = req.authUser?.role === USER_ROLES.CLIENT ? req.authUser.id : null;
  const properties = await withFavoriteFlags(result.properties, userId);
  res.json({
    properties,
    page: result.page,
    pageSize: result.pageSize,
    total: result.total,
    totalPages: result.totalPages,
  });
});

export const getPropertyFacets = asyncHandler(async (_req, res) => {
  const facets = await getFacets();
  res.json({ facets });
});

export const getFeaturedProperties = asyncHandler(async (req, res) => {
  const rows = await listFeatured(Number(req.query.limit) || 12);
  const userId = req.authUser?.role === USER_ROLES.CLIENT ? req.authUser.id : null;
  const properties = await withFavoriteFlags(rows, userId);
  res.json({ properties });
});

export const getPropertyBySlugHandler = asyncHandler(async (req, res) => {
  const row = await getPropertyBySlug(req.params.slug);
  if (!row) {
    return res.status(404).json({ error: true, message: "Not found" });
  }
  let isFavorite = false;
  if (req.authUser?.role === USER_ROLES.CLIENT) {
    const fav = await Favorite.findOne({
      where: { userId: req.authUser.id, propertyId: row.id },
      attributes: ["id"],
    });
    isFavorite = Boolean(fav);
  }
  res.json({ property: serializeProperty(row, { isFavorite }) });
});

export const getAvailabilityBySlug = asyncHandler(async (req, res) => {
  const row = await getPropertyBySlug(req.params.slug);
  if (!row) {
    return res.status(404).json({ error: true, message: "Not found" });
  }
  const from = String(req.query.from || "").trim();
  const to = String(req.query.to || "").trim();
  if (!from || !to || from >= to) {
    throw new AppError("Query `from` and `to` (YYYY-MM-DD) are required; to must be after from.", 400);
  }
  const ranges = await listBlockedRangesForProperty(row.id, from, to);
  res.json({ propertyId: String(row.id), slug: row.slug, ranges });
});

export const listManagedProperties = asyncHandler(async (req, res) => {
  const role = req.authUser.role;
  const q = normalizeListQuery(req);
  const scope =
    role === USER_ROLES.ADMIN
      ? { publishedOnly: false }
      : { publishedOnly: false, ownerId: BigInt(req.authUser.id) };
  const result = await listProperties(q, scope);
  res.json({
    properties: result.properties.map((r) => serializeProperty(r)),
    page: result.page,
    pageSize: result.pageSize,
    total: result.total,
    totalPages: result.totalPages,
  });
});

export const getManagedPropertyByIdHandler = asyncHandler(async (req, res) => {
  let id;
  try {
    id = BigInt(req.params.id);
  } catch {
    return res.status(400).json({ error: true, message: "Invalid property id" });
  }
  const row = await getPropertyByIdForOwner(id, req.authUser.id, req.authUser.role);
  if (!row) {
    return res.status(404).json({ error: true, message: "Not found" });
  }
  res.json({ property: serializeProperty(row, { galleryWithIds: true }) });
});

export const createPropertyHandler = asyncHandler(async (req, res) => {
  const required = [
    "title",
    "location",
    "description",
    "propertyType",
    "pricePerNight",
    "maxGuests",
    "bedrooms",
    "baths",
  ];
  for (const k of required) {
    if (req.body[k] === undefined || req.body[k] === null || req.body[k] === "") {
      throw new AppError(`Missing required field: ${k}`, 400);
    }
  }
  const ownerId = BigInt(req.authUser.id);
  const row = await createProperty(req.body, ownerId);
  res.status(201).json({ property: serializeProperty(row, { galleryWithIds: true }) });
});

export const updatePropertyHandler = asyncHandler(async (req, res) => {
  const id = BigInt(req.params.id);
  const row = await updateProperty(id, req.body, req.authUser.id, req.authUser.role);
  if (!row) {
    return res.status(404).json({ error: true, message: "Not found" });
  }
  res.json({ property: serializeProperty(row, { galleryWithIds: true }) });
});

export const deletePropertyHandler = asyncHandler(async (req, res) => {
  const id = BigInt(req.params.id);
  const ok = await deleteProperty(id, req.authUser.id, req.authUser.role);
  if (!ok) {
    return res.status(404).json({ error: true, message: "Not found" });
  }
  res.status(204).send();
});

export const uploadPropertyImagesHandler = asyncHandler(async (req, res) => {
  const id = BigInt(req.params.id);
  const files = req.files || [];
  if (!files.length) {
    throw new AppError("No image files received", 400);
  }
  const urls = files.map((f) => `/uploads/properties/${f.filename}`);
  const row = await appendPropertyImages(id, urls, req.authUser.id, req.authUser.role);
  if (!row) {
    return res.status(404).json({ error: true, message: "Not found" });
  }
  res.json({ urls, property: serializeProperty(row, { galleryWithIds: true }) });
});

export const deletePropertyImageHandler = asyncHandler(async (req, res) => {
  const id = BigInt(req.params.id);
  const imageId = String(req.params.imageId || "").trim();
  if (!imageId) {
    return res.status(400).json({ error: true, message: "Missing image id" });
  }
  const row = await deletePropertyImage(id, imageId, req.authUser.id, req.authUser.role);
  if (!row) {
    return res.status(404).json({ error: true, message: "Not found" });
  }
  res.json({ property: serializeProperty(row, { galleryWithIds: true }) });
});

/** Replaces listing card cover (`coverImageUrl`) with one uploaded file (field `cover`). */
export const uploadPropertyCoverHandler = asyncHandler(async (req, res) => {
  const id = BigInt(req.params.id);
  const file = req.file;
  if (!file) {
    throw new AppError("No cover image received (multipart field: cover)", 400);
  }
  const url = `/uploads/properties/${file.filename}`;
  const row = await updateProperty(id, { coverImageUrl: url }, req.authUser.id, req.authUser.role);
  if (!row) {
    return res.status(404).json({ error: true, message: "Not found" });
  }
  res.json({ coverImageUrl: url, property: serializeProperty(row, { galleryWithIds: true }) });
});

export const patchFeaturedHandler = asyncHandler(async (req, res) => {
  const id = BigInt(req.params.id);
  const row = await updateFeaturedFields(
    id,
    { isFeatured: req.body.isFeatured, featuredSortOrder: req.body.featuredSortOrder },
    req.authUser.id,
    req.authUser.role,
  );
  if (!row) {
    return res.status(404).json({ error: true, message: "Not found" });
  }
  res.json({ property: serializeProperty(row, { galleryWithIds: true }) });
});
