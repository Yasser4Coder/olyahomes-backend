/**
 * Coerce property amenities to a clean string[] for JSON column + API.
 * Handles MySQL/Sequelize returning JSON as string, Buffer, plain object, etc.
 * @param {unknown} v
 * @returns {string[]}
 */
export function normalizeAmenities(v) {
  if (v == null || v === "") return [];
  if (Buffer.isBuffer(v)) {
    try {
      return normalizeAmenities(JSON.parse(v.toString("utf8")));
    } catch {
      return [];
    }
  }
  if (Array.isArray(v)) {
    return v
      .map((x) => (typeof x === "string" ? x.trim() : x != null ? String(x).trim() : ""))
      .filter(Boolean)
      .slice(0, 64);
  }
  if (typeof v === "string") {
    const t = v.trim();
    if (!t) return [];
    if (t.startsWith("[") || t.startsWith("{")) {
      try {
        return normalizeAmenities(JSON.parse(t));
      } catch {
        /* fall through */
      }
    }
    return t
      .split(/[,|]/)
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 64);
  }
  if (typeof v === "object") {
    return Object.values(v)
      .map((x) => (typeof x === "string" ? x.trim() : String(x ?? "").trim()))
      .filter(Boolean)
      .slice(0, 64);
  }
  return [];
}
