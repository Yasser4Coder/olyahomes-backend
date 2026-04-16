/** HTTP-only cookie names — access sent on `/api`; refresh on `/api/v1/auth` only. */
export const ACCESS_TOKEN_COOKIE = "olya_access";
export const REFRESH_TOKEN_COOKIE = "olya_refresh";

export const ACCESS_TOKEN_TTL_MS = 15 * 60 * 1000;
export const REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/** Cookie path so refresh is not sent to every static asset. */
export const ACCESS_COOKIE_PATH = "/api";
export const REFRESH_COOKIE_PATH = "/api/v1/auth";

export const AUTH_ERROR_CODES = Object.freeze({
  USE_GOOGLE_SIGN_IN: "USE_GOOGLE_SIGN_IN",
  EMAIL_REGISTERED_WITH_GOOGLE: "EMAIL_REGISTERED_WITH_GOOGLE",
  INVALID_CREDENTIALS: "INVALID_CREDENTIALS",
  VALIDATION_ERROR: "VALIDATION_ERROR",
});
