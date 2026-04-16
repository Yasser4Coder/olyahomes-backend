import crypto from "crypto";

/** Uppercase alphanumerics without ambiguous 0/O/1/I. */
const ALPH = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

/** Public booking code (12 chars) — not sequential, safe to share in URLs and emails. */
export function generateBookingRef() {
  const bytes = crypto.randomBytes(12);
  let s = "";
  for (let i = 0; i < 12; i++) {
    s += ALPH[bytes[i] % ALPH.length];
  }
  return s;
}
