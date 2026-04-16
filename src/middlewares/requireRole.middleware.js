/**
 * After `authMiddleware`, require one of the allowed roles.
 * @param {...string} allowedRoles
 */
export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    const role = req.authUser?.role;
    if (!role || !allowedRoles.includes(role)) {
      return res.status(403).json({ error: true, message: "Forbidden" });
    }
    next();
  };
}
