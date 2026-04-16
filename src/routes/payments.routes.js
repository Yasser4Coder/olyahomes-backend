import { Router } from "express";
import rateLimit from "express-rate-limit";
import { USER_ROLES } from "../config/constants.js";
import * as paymentsController from "../controllers/payments.controller.js";
import { authMiddleware } from "../middlewares/auth.middleware.js";
import { requireRole } from "../middlewares/requireRole.middleware.js";

const router = Router();

const checkoutLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: true, message: "Too many checkout attempts. Try again later." },
});

router.post(
  "/checkout-session",
  checkoutLimiter,
  authMiddleware,
  requireRole(USER_ROLES.CLIENT),
  paymentsController.createCheckoutSession,
);

router.get(
  "/checkout-status",
  authMiddleware,
  requireRole(USER_ROLES.CLIENT),
  paymentsController.checkoutSessionStatus,
);

router.get(
  "/receipt/:bookingId",
  authMiddleware,
  requireRole(USER_ROLES.CLIENT),
  paymentsController.downloadReceiptPdf,
);

export default router;
