import { ACCESS_TOKEN_COOKIE } from "../config/auth.constants.js";
import { env } from "../config/env.js";
import { verifyAccessToken } from "../utils/token.util.js";

/**
 * Attaches `req.authUser` when a valid access cookie is present; otherwise continues without user.
 */
export function optionalAuthMiddleware(req, res, next) {
  const token = req.cookies?.[ACCESS_TOKEN_COOKIE];
  if (!token || !env.jwtAccessSecret) {
    return next();
  }
  try {
    const decoded = verifyAccessToken(token);
    req.authUser = {
      id: decoded.sub,
      email: decoded.email,
      role: decoded.role,
    };
  } catch {
    // ignore invalid token for optional auth
  }
  next();
}
