import { Router } from "express";
import rateLimit from "express-rate-limit";
import passport from "passport";
import { USER_ROLES } from "../config/constants.js";
import { env } from "../config/env.js";
import { configureGoogleStrategy } from "../config/googleStrategy.js";
import * as authController from "../controllers/auth.controller.js";
import { authMiddleware } from "../middlewares/auth.middleware.js";
import { requireRole } from "../middlewares/requireRole.middleware.js";

configureGoogleStrategy();

const router = Router();

const authStrict = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: true, message: "Too many attempts. Try again later." },
});

const refreshLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
});

router.post("/register", authStrict, authController.register);
router.post("/login", authStrict, authController.login);
router.post("/refresh", refreshLimiter, authController.refresh);
router.post("/logout", authController.logout);

router.get("/me", authMiddleware, authController.me);
router.post("/password", authStrict, authMiddleware, authController.setPassword);
router.get(
  "/admin/ping",
  authMiddleware,
  requireRole(USER_ROLES.ADMIN),
  authController.adminOnlyPing,
);

const googleOn = Boolean(
  env.googleClientId && env.googleClientSecret && env.googleCallbackUrl,
);

if (googleOn) {
  router.get(
    "/google",
    passport.authenticate("google", { scope: ["profile", "email"], session: false }),
  );
  router.get(
    "/google/callback",
    (req, res, next) => {
      passport.authenticate("google", { session: false }, (err, user) => {
        if (err) {
          return next(err);
        }
        if (!user) {
          return res.redirect(`${env.frontendBaseUrl}/login?error=google_denied`);
        }
        req.user = user;
        return next();
      })(req, res, next);
    },
    authController.googleSuccess,
  );
}

export default router;
