import { env } from "../config/env.js";
import { User } from "../models/index.js";
import * as authService from "../services/auth.service.js";
import { AppError } from "../utils/AppError.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { loginSchema, registerSchema, setPasswordSchema } from "../validation/auth.schemas.js";

export const register = asyncHandler(async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new AppError("Validation failed", 400, "VALIDATION_ERROR", parsed.error.flatten());
  }
  const user = await authService.registerLocal(req, res, parsed.data);
  res.status(201).json({ user });
});

export const login = asyncHandler(async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new AppError("Validation failed", 400, "VALIDATION_ERROR", parsed.error.flatten());
  }
  const user = await authService.loginLocal(req, res, parsed.data);
  res.json({ user });
});

export const refresh = asyncHandler(async (req, res) => {
  const user = await authService.refreshSession(req, res);
  res.json({ user });
});

export const logout = asyncHandler(async (req, res) => {
  await authService.logout(req, res);
  res.status(204).end();
});

export const me = asyncHandler(async (req, res) => {
  const user = await User.findByPk(req.authUser.id);
  if (!user) {
    return res.status(401).json({ error: true, message: "Unauthorized" });
  }
  res.json({ user: authService.toPublicUser(user) });
});

export const setPassword = asyncHandler(async (req, res) => {
  const parsed = setPasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    throw new AppError("Validation failed", 400, "VALIDATION_ERROR", parsed.error.flatten());
  }
  const user = await authService.updatePasswordForUser(req.authUser.id, parsed.data);
  res.json({ user });
});

/** RBAC example — protect admin routes with `requireRole(USER_ROLES.ADMIN)`. */
export const adminOnlyPing = asyncHandler(async (req, res) => {
  res.json({ ok: true, role: req.authUser.role });
});

export const googleSuccess = asyncHandler(async (req, res) => {
  const user = req.user;
  if (!user) {
    return res.redirect(`${env.frontendBaseUrl}/login?error=google_auth_failed`);
  }
  await authService.issueSession(req, res, user);
  /** Auth is in HTTP-only cookies — avoid query flags (history / Referer noise). */
  res.redirect(`${env.frontendBaseUrl.replace(/\/$/, "")}/account/`);
});
