import { Favorite, Property, PropertyImage } from "../models/index.js";
import { PROPERTY_STATUSES } from "../config/constants.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { AppError } from "../utils/AppError.js";

function serializeFavoriteRow(fav) {
  const j = fav.get({ plain: true });
  const p = j.property;
  if (!p) return null;
  const imgs = (p.images || []).map((i) => i.url).filter(Boolean);
  return {
    favoriteId: String(j.id),
    property: {
      id: String(p.id),
      slug: p.slug,
      title: p.title,
      location: p.location,
      city: p.city,
      coverImage: p.coverImageUrl,
      pricePerNight: Number(p.pricePerNight),
      guests: p.maxGuests,
      bedrooms: p.bedrooms,
      baths: p.baths,
      images: imgs.length ? imgs : [p.coverImageUrl],
    },
  };
}

export const listMyFavorites = asyncHandler(async (req, res) => {
  const rows = await Favorite.findAll({
    where: { userId: req.authUser.id },
    include: [
      {
        model: Property,
        as: "property",
        where: { status: PROPERTY_STATUSES.PUBLISHED },
        required: true,
        include: [
          {
            model: PropertyImage,
            as: "images",
            attributes: ["url", "sortOrder"],
            required: false,
            separate: true,
            order: [["sortOrder", "ASC"]],
          },
        ],
      },
    ],
    order: [["id", "DESC"]],
  });
  res.json({ favorites: rows.map(serializeFavoriteRow).filter(Boolean) });
});

export const addFavorite = asyncHandler(async (req, res) => {
  const propertyId = BigInt(req.params.propertyId);
  const prop = await Property.findOne({
    where: { id: propertyId, status: PROPERTY_STATUSES.PUBLISHED },
    attributes: ["id"],
  });
  if (!prop) {
    throw new AppError("Property not found", 404);
  }
  const [row, created] = await Favorite.findOrCreate({
    where: { userId: req.authUser.id, propertyId },
  });
  res.status(created ? 201 : 200).json({ ok: true, favoriteId: String(row.id) });
});

export const removeFavorite = asyncHandler(async (req, res) => {
  const propertyId = BigInt(req.params.propertyId);
  const n = await Favorite.destroy({
    where: { userId: req.authUser.id, propertyId },
  });
  if (!n) {
    return res.status(404).json({ error: true, message: "Favorite not found" });
  }
  res.status(204).send();
});
