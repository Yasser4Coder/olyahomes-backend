import { Router } from "express";
import { authMiddleware } from "../middlewares/auth.middleware.js";
import { requireRole } from "../middlewares/requireRole.middleware.js";
import { USER_ROLES } from "../config/constants.js";
import { getDashboardOverview, getDashboardSummary, listContactMessages, listPayments, listUsers, updateUserRole } from "../controllers/dashboard.controller.js";
import {
  createDashboardTestimonial,
  deleteDashboardTestimonial,
  listDashboardTestimonials,
  updateDashboardTestimonial,
} from "../controllers/testimonials.controller.js";

const router = Router();

router.get(
  "/summary",
  authMiddleware,
  requireRole(USER_ROLES.ADMIN, USER_ROLES.OWNER),
  getDashboardSummary,
);

router.get(
  "/overview",
  authMiddleware,
  requireRole(USER_ROLES.ADMIN, USER_ROLES.OWNER),
  getDashboardOverview,
);

router.get(
  "/contact-messages",
  authMiddleware,
  requireRole(USER_ROLES.ADMIN, USER_ROLES.OWNER),
  listContactMessages,
);

router.get(
  "/payments",
  authMiddleware,
  requireRole(USER_ROLES.ADMIN, USER_ROLES.OWNER),
  listPayments,
);

router.get(
  "/users",
  authMiddleware,
  requireRole(USER_ROLES.ADMIN, USER_ROLES.OWNER),
  listUsers,
);

router.get(
  "/testimonials",
  authMiddleware,
  requireRole(USER_ROLES.ADMIN, USER_ROLES.OWNER),
  listDashboardTestimonials,
);

router.post(
  "/testimonials",
  authMiddleware,
  requireRole(USER_ROLES.ADMIN, USER_ROLES.OWNER),
  createDashboardTestimonial,
);

router.patch(
  "/testimonials/:id",
  authMiddleware,
  requireRole(USER_ROLES.ADMIN, USER_ROLES.OWNER),
  updateDashboardTestimonial,
);

router.delete(
  "/testimonials/:id",
  authMiddleware,
  requireRole(USER_ROLES.ADMIN, USER_ROLES.OWNER),
  deleteDashboardTestimonial,
);

router.patch(
  "/users/:userId/role",
  authMiddleware,
  requireRole(USER_ROLES.ADMIN, USER_ROLES.OWNER),
  updateUserRole,
);

export default router;
