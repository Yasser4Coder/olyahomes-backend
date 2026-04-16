import crypto from "crypto";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";

const ACCESS_TYP = "access";

/**
 * @param {string} rawRefresh
 */
export function hashRefreshToken(rawRefresh) {
  return crypto.createHash("sha256").update(rawRefresh, "utf8").digest("hex");
}

/**
 * @param {{ id: number|string, email: string, role: string }} user
 */
export function signAccessToken(user) {
  if (!env.jwtAccessSecret) {
    throw new Error("JWT_ACCESS_SECRET is not configured");
  }
  return jwt.sign(
    {
      sub: String(user.id),
      email: user.email,
      role: user.role,
      typ: ACCESS_TYP,
    },
    env.jwtAccessSecret,
    { expiresIn: "15m" },
  );
}

/**
 * @param {string} token
 */
export function verifyAccessToken(token) {
  if (!env.jwtAccessSecret) {
    throw new Error("JWT_ACCESS_SECRET is not configured");
  }
  const decoded = jwt.verify(token, env.jwtAccessSecret);
  if (typeof decoded !== "object" || decoded === null || decoded.typ !== ACCESS_TYP) {
    const err = new Error("Invalid access token");
    err.name = "JsonWebTokenError";
    throw err;
  }
  return decoded;
}
