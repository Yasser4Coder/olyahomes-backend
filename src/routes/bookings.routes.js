import { Router } from "express";
import {
  cancelBookingAsHostHandler,
  confirmBookingAsHostHandler,
  createMyBooking,
  guestCancelBookingHandler,
  listHostBookings,
  listMyBookings,
  previewGuestCancelHandler,
} from "../controllers/bookings.controller.js";
import { authMiddleware } from "../middlewares/auth.middleware.js";
import { requireRole } from "../middlewares/requireRole.middleware.js";
import { USER_ROLES } from "../config/constants.js";

const router = Router();

router.get("/me", authMiddleware, listMyBookings);
router.get(
  "/me/cancel-preview",
  authMiddleware,
  requireRole(USER_ROLES.CLIENT),
  previewGuestCancelHandler,
);
router.post(
  "/me/cancel",
  authMiddleware,
  requireRole(USER_ROLES.CLIENT),
  guestCancelBookingHandler,
);
router.get("/host", authMiddleware, requireRole(USER_ROLES.OWNER, USER_ROLES.ADMIN), listHostBookings);
router.post(
  "/:id/confirm",
  authMiddleware,
  requireRole(USER_ROLES.OWNER, USER_ROLES.ADMIN),
  confirmBookingAsHostHandler,
);
router.post(
  "/:id/cancel",
  authMiddleware,
  requireRole(USER_ROLES.OWNER, USER_ROLES.ADMIN),
  cancelBookingAsHostHandler,
);
router.post("/", authMiddleware, requireRole(USER_ROLES.CLIENT), createMyBooking);

export default router;
