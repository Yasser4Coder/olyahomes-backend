import { Op } from "sequelize";
import { Testimonial } from "../models/index.js";
import { AppError } from "../utils/AppError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { TESTIMONIAL_AVATAR_TYPES } from "../models/testimonial.model.js";

function serializeTestimonial(row) {
  const t = row.get ? row.get({ plain: true }) : row;
  const avatarType = t.avatarType || TESTIMONIAL_AVATAR_TYPES.SINGLE;
  return {
    id: String(t.id),
    quote: t.quote,
    name: t.name,
    meta: t.meta || "",
    rating: Number(t.rating) || 5,
    isPublished: Boolean(t.isPublished),
    sortOrder: Number(t.sortOrder) || 0,
    avatar: avatarType === TESTIMONIAL_AVATAR_TYPES.COUPLE
      ? {
          type: "couple",
          letters: [String(t.initials || "").trim().slice(0, 2), String(t.secondaryInitials || "").trim().slice(0, 2)],
        }
      : {
          type: "single",
          initials: String(t.initials || "").trim().slice(0, 4),
        },
    createdAt: t.created_at ? new Date(t.created_at).toISOString() : null,
  };
}

function normalizePayload(body, { partial = false } = {}) {
  const src = body && typeof body === "object" ? body : {};
  const avatarType = src.avatarType != null ? String(src.avatarType).trim() : undefined;
  const quote = src.quote != null ? String(src.quote).trim() : undefined;
  const name = src.name != null ? String(src.name).trim() : undefined;
  const meta = src.meta != null ? String(src.meta).trim() : undefined;
  const initials = src.initials != null ? String(src.initials).trim().toUpperCase() : undefined;
  const secondaryInitials = src.secondaryInitials != null ? String(src.secondaryInitials).trim().toUpperCase() : undefined;
  const out = {};

  if (!partial || quote !== undefined) {
    if (!quote) throw new AppError("quote is required", 400);
    out.quote = quote;
  }
  if (!partial || name !== undefined) {
    if (!name) throw new AppError("name is required", 400);
    out.name = name;
  }
  if (!partial || meta !== undefined) out.meta = meta || null;
  if (!partial || src.rating !== undefined) {
    const rating = Number(src.rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      throw new AppError("rating must be an integer between 1 and 5", 400);
    }
    out.rating = rating;
  }
  if (!partial || avatarType !== undefined) {
    const type = avatarType || TESTIMONIAL_AVATAR_TYPES.SINGLE;
    if (!Object.values(TESTIMONIAL_AVATAR_TYPES).includes(type)) {
      throw new AppError("Invalid avatarType", 400);
    }
    out.avatarType = type;
  }
  if (!partial || initials !== undefined) {
    if (!initials) throw new AppError("initials are required", 400);
    out.initials = initials.slice(0, 4);
  }
  if (!partial || secondaryInitials !== undefined) {
    out.secondaryInitials = secondaryInitials ? secondaryInitials.slice(0, 4) : null;
  }
  if (!partial || src.isPublished !== undefined) {
    out.isPublished = Boolean(src.isPublished);
  }
  if (!partial || src.sortOrder !== undefined) {
    const sortOrder = Number.parseInt(String(src.sortOrder ?? "0"), 10);
    out.sortOrder = Number.isFinite(sortOrder) ? sortOrder : 0;
  }

  const finalAvatarType = out.avatarType ?? avatarType ?? undefined;
  if (finalAvatarType === TESTIMONIAL_AVATAR_TYPES.COUPLE && !partial) {
    if (!out.initials || !out.secondaryInitials) {
      throw new AppError("Couple avatars require initials and secondaryInitials", 400);
    }
  }

  return out;
}

export const listPublicTestimonials = asyncHandler(async (_req, res) => {
  const rows = await Testimonial.findAll({
    where: { isPublished: true },
    order: [["sort_order", "ASC"], ["created_at", "DESC"]],
  });
  res.json({ testimonials: rows.map((r) => serializeTestimonial(r)) });
});

export const listDashboardTestimonials = asyncHandler(async (req, res) => {
  const page = Math.max(1, Number.parseInt(String(req.query?.page ?? "1"), 10) || 1);
  const pageSize = Math.min(50, Math.max(1, Number.parseInt(String(req.query?.pageSize ?? "20"), 10) || 20));
  const offset = (page - 1) * pageSize;
  const q = typeof req.query?.q === "string" ? req.query.q.trim() : "";
  const publishedRaw = typeof req.query?.published === "string" ? req.query.published.trim().toLowerCase() : "";

  const where = {};
  if (publishedRaw === "true") where.isPublished = true;
  if (publishedRaw === "false") where.isPublished = false;
  if (q) {
    const like = `%${q.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_")}%`;
    where[Op.or] = [
      { quote: { [Op.like]: like } },
      { name: { [Op.like]: like } },
      { meta: { [Op.like]: like } },
      { initials: { [Op.like]: like } },
    ];
  }

  const { rows, count } = await Testimonial.findAndCountAll({
    where,
    order: [["sort_order", "ASC"], ["created_at", "DESC"]],
    limit: pageSize,
    offset,
  });

  res.json({
    testimonials: rows.map((r) => serializeTestimonial(r)),
    page,
    pageSize,
    total: typeof count === "number" ? count : count.length,
    totalPages: Math.max(1, Math.ceil((typeof count === "number" ? count : count.length) / pageSize)),
  });
});

export const createDashboardTestimonial = asyncHandler(async (req, res) => {
  const payload = normalizePayload(req.body);
  const row = await Testimonial.create(payload);
  res.status(201).json({ testimonial: serializeTestimonial(row) });
});

export const updateDashboardTestimonial = asyncHandler(async (req, res) => {
  const id = BigInt(req.params.id);
  const row = await Testimonial.findByPk(id);
  if (!row) {
    throw new AppError("Testimonial not found", 404);
  }
  const payload = normalizePayload(req.body, { partial: true });
  await row.update(payload);
  res.json({ testimonial: serializeTestimonial(row) });
});

export const deleteDashboardTestimonial = asyncHandler(async (req, res) => {
  const id = BigInt(req.params.id);
  const count = await Testimonial.destroy({ where: { id } });
  if (!count) {
    throw new AppError("Testimonial not found", 404);
  }
  res.status(204).end();
});
