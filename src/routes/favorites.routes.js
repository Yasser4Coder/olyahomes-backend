import { Router } from "express";
import { authMiddleware } from "../middlewares/auth.middleware.js";
import { requireRole } from "../middlewares/requireRole.middleware.js";
import { USER_ROLES } from "../config/constants.js";
import * as fc from "../controllers/favorites.controller.js";

const router = Router();

router.use(authMiddleware);
router.use(requireRole(USER_ROLES.CLIENT));

router.get("/", fc.listMyFavorites);
router.post("/:propertyId", fc.addFavorite);
router.delete("/:propertyId", fc.removeFavorite);

export default router;
