import bcrypt from "bcryptjs";
import crypto from "crypto";
import { Op } from "sequelize";
import { USER_ROLES } from "../config/constants.js";
import {
  AUTH_ERROR_CODES,
  REFRESH_TOKEN_COOKIE,
  REFRESH_TOKEN_TTL_MS,
} from "../config/auth.constants.js";
import { RefreshToken, User } from "../models/index.js";
import { AppError } from "../utils/AppError.js";
import { clearAuthCookies, setAuthCookies } from "../utils/authCookies.util.js";
import { hashRefreshToken, signAccessToken } from "../utils/token.util.js";

const BCRYPT_ROUNDS = 12;

/**
 * @param {import("../models/index.js").User} user
 */
export function toPublicUser(user) {
  return {
    id: String(user.id),
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    phone: user.phone,
    avatarUrl: user.avatarUrl,
    emailVerifiedAt: user.emailVerifiedAt,
    /** False for Google-only accounts until they set a password on `/account`. */
    hasPassword: Boolean(user.passwordHash),
  };
}

/**
 * @param {import("express").Request} req
 * @param {import("express").Response} res
 * @param {import("../models/index.js").User} user
 */
export async function issueSession(req, res, user) {
  const accessToken = signAccessToken(user);
  const rawRefresh = crypto.randomBytes(48).toString("hex");
  const tokenHash = hashRefreshToken(rawRefresh);
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_MS);

  await RefreshToken.create({
    userId: user.id,
    tokenHash,
    expiresAt,
    userAgent: req.get("user-agent")?.slice(0, 512) || null,
    ip: req.ip || null,
  });

  setAuthCookies(res, accessToken, rawRefresh);
}

/**
 * @param {import("express").Request} req
 * @param {import("express").Response} res
 * @param {{ fullName: string, email: string, password: string, phone?: string|null }} input
 */
export async function registerLocal(req, res, input) {
  const email = input.email.toLowerCase().trim();
  const existing = await User.findOne({ where: { email } });

  if (existing) {
    if (!existing.passwordHash && existing.googleId) {
      throw new AppError(
        "This email is already registered with Google. Please sign in with Google.",
        409,
        AUTH_ERROR_CODES.EMAIL_REGISTERED_WITH_GOOGLE,
      );
    }
    throw new AppError("An account with this email already exists.", 409);
  }

  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);

  const user = await User.create({
    email,
    fullName: input.fullName.trim(),
    passwordHash,
    phone: input.phone?.trim() || null,
    role: USER_ROLES.CLIENT,
  });

  await issueSession(req, res, user);
  return toPublicUser(user);
}

/**
 * @param {import("express").Request} req
 * @param {import("express").Response} res
 * @param {{ email: string, password: string }} input
 */
export async function loginLocal(req, res, input) {
  const email = input.email.toLowerCase().trim();
  const user = await User.findOne({ where: { email } });

  if (!user) {
    throw new AppError("Invalid email or password.", 401, AUTH_ERROR_CODES.INVALID_CREDENTIALS);
  }

  if (!user.passwordHash) {
    throw new AppError(
      "This email is linked to Google. Please use Google Sign-In.",
      400,
      AUTH_ERROR_CODES.USE_GOOGLE_SIGN_IN,
    );
  }

  const ok = await bcrypt.compare(input.password, user.passwordHash);
  if (!ok) {
    throw new AppError("Invalid email or password.", 401, AUTH_ERROR_CODES.INVALID_CREDENTIALS);
  }

  await issueSession(req, res, user);
  return toPublicUser(user);
}

/**
 * Set first password (Google-only users) or change existing password.
 * @param {bigint|string} userId
 * @param {{ newPassword: string, currentPassword?: string|null }} input
 */
export async function updatePasswordForUser(userId, input) {
  const user = await User.findByPk(userId);
  if (!user) {
    throw new AppError("Unauthorized", 401);
  }

  const newPassword = input.newPassword;
  const currentRaw = input.currentPassword != null ? String(input.currentPassword) : "";

  if (user.passwordHash) {
    if (!currentRaw.trim()) {
      throw new AppError("Current password is required.", 400);
    }
    const ok = await bcrypt.compare(currentRaw, user.passwordHash);
    if (!ok) {
      throw new AppError("Current password is incorrect.", 401, AUTH_ERROR_CODES.INVALID_CREDENTIALS);
    }
  }

  const passwordHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
  await user.update({ passwordHash });
  await user.reload();
  return toPublicUser(user);
}

/**
 * Passport Google verify — find/link/create by email (unique identity).
 * @param {import("passport-google-oauth20").Profile} profile
 */
export async function upsertGoogleUser(profile) {
  const email = profile.emails?.[0]?.value?.toLowerCase().trim();
  if (!email) {
    throw new AppError("Google did not return an email address.", 400);
  }

  const googleId = profile.id;
  const fullName =
    (profile.displayName && profile.displayName.trim()) || email.split("@")[0];
  const avatarUrl = profile.photos?.[0]?.value || null;

  let user = await User.findOne({ where: { googleId } });
  if (user) {
    if (user.email !== email) {
      await user.update({ email, fullName, avatarUrl: user.avatarUrl || avatarUrl });
    } else if (avatarUrl && !user.avatarUrl) {
      await user.update({ avatarUrl });
    }
    return user;
  }

  user = await User.findOne({ where: { email } });
  if (user) {
    if (user.googleId && user.googleId !== googleId) {
      throw new AppError("This email is linked to a different Google account.", 409);
    }
    await user.update({
      googleId,
      fullName: user.fullName || fullName,
      avatarUrl: user.avatarUrl || avatarUrl,
      emailVerifiedAt: user.emailVerifiedAt || new Date(),
    });
    return user.reload();
  }

  return User.create({
    email,
    googleId,
    fullName,
    passwordHash: null,
    phone: null,
    role: USER_ROLES.CLIENT,
    emailVerifiedAt: new Date(),
    avatarUrl,
  });
}

/**
 * Rotate refresh: consume cookie token, issue new pair.
 * @param {import("express").Request} req
 * @param {import("express").Response} res
 */
export async function refreshSession(req, res) {
  const raw = req.cookies?.[REFRESH_TOKEN_COOKIE];
  if (!raw) {
    throw new AppError("Unauthorized", 401);
  }

  const tokenHash = hashRefreshToken(raw);
  const row = await RefreshToken.findOne({
    where: {
      tokenHash,
      revokedAt: { [Op.is]: null },
      expiresAt: { [Op.gt]: new Date() },
    },
    include: [{ model: User, as: "user" }],
  });

  if (!row || !row.user) {
    clearAuthCookies(res);
    throw new AppError("Invalid or expired session.", 403);
  }

  const user = row.user;
  await row.destroy();

  await issueSession(req, res, user);
  return toPublicUser(user);
}

/**
 * @param {import("express").Request} req
 * @param {import("express").Response} res
 */
export async function logout(req, res) {
  const raw = req.cookies?.[REFRESH_TOKEN_COOKIE];
  if (raw) {
    const tokenHash = hashRefreshToken(raw);
    await RefreshToken.update(
      { revokedAt: new Date() },
      { where: { tokenHash, revokedAt: { [Op.is]: null } } },
    );
  }
  clearAuthCookies(res);
}
