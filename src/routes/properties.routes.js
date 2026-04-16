import { Router } from "express";
import * as pc from "../controllers/properties.controller.js";
import { authMiddleware } from "../middlewares/auth.middleware.js";
import { optionalAuthMiddleware } from "../middlewares/optionalAuth.middleware.js";
import { requireRole } from "../middlewares/requireRole.middleware.js";
import { USER_ROLES } from "../config/constants.js";
import {
  uploadPropertyCoverMiddleware,
  uploadPropertyImagesMiddleware,
} from "../middlewares/propertyImageUpload.middleware.js";

const router = Router();
const staff = [USER_ROLES.ADMIN, USER_ROLES.OWNER];

router.get("/facets", pc.getPropertyFacets);
router.get("/featured", optionalAuthMiddleware, pc.getFeaturedProperties);
router.get("/manage", authMiddleware, requireRole(...staff), pc.listManagedProperties);
router.get("/by-slug/:slug/availability", pc.getAvailabilityBySlug);
router.get("/by-slug/:slug", optionalAuthMiddleware, pc.getPropertyBySlugHandler);
router.get("/", optionalAuthMiddleware, pc.listPublicProperties);
/** Owner/admin — any status, includes gallery rows (for dashboard). Must stay after literal GET paths. */
router.get("/:id", authMiddleware, requireRole(...staff), pc.getManagedPropertyByIdHandler);

router.post("/", authMiddleware, requireRole(...staff), pc.createPropertyHandler);
router.patch("/:id/featured", authMiddleware, requireRole(...staff), pc.patchFeaturedHandler);
router.patch("/:id", authMiddleware, requireRole(...staff), pc.updatePropertyHandler);
router.delete("/:id", authMiddleware, requireRole(...staff), pc.deletePropertyHandler);
router.post(
  "/:id/cover",
  authMiddleware,
  requireRole(...staff),
  (req, res, next) => {
    uploadPropertyCoverMiddleware(req, res, (err) => {
      if (err) {
        return res.status(400).json({ error: true, message: err.message || "Upload failed" });
      }
      next();
    });
  },
  pc.uploadPropertyCoverHandler,
);
router.post(
  "/:id/images",
  authMiddleware,
  requireRole(...staff),
  (req, res, next) => {
    uploadPropertyImagesMiddleware(req, res, (err) => {
      if (err) {
        return res.status(400).json({ error: true, message: err.message || "Upload failed" });
      }
      next();
    });
  },
  pc.uploadPropertyImagesHandler,
);
router.delete(
  "/:id/images/:imageId",
  authMiddleware,
  requireRole(...staff),
  pc.deletePropertyImageHandler,
);

export default router;
