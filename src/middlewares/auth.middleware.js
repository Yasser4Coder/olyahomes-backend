import { ACCESS_TOKEN_COOKIE } from "../config/auth.constants.js";
import { env } from "../config/env.js";
import { verifyAccessToken } from "../utils/token.util.js";

/**
 * Requires a valid access JWT in the HTTP-only cookie.
 * Attaches `req.authUser = { id, email, role }`.
 */
export function authMiddleware(req, res, next) {
  const token = req.cookies?.[ACCESS_TOKEN_COOKIE];

  if (!token) {
    return res.status(401).json({ error: true, message: "Unauthorized" });
  }

  if (!env.jwtAccessSecret) {
    return res.status(503).json({ error: true, message: "Authentication is not configured" });
  }

  try {
    const decoded = verifyAccessToken(token);
    req.authUser = {
      id: decoded.sub,
      email: decoded.email,
      role: decoded.role,
    };
    next();
  } catch {
    return res.status(403).json({ error: true, message: "Invalid or expired token" });
  }
}
