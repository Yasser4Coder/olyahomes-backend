import { isProduction } from "../config/env.js";
import {
  ACCESS_COOKIE_PATH,
  ACCESS_TOKEN_COOKIE,
  ACCESS_TOKEN_TTL_MS,
  REFRESH_COOKIE_PATH,
  REFRESH_TOKEN_COOKIE,
  REFRESH_TOKEN_TTL_MS,
} from "../config/auth.constants.js";

const baseCookie = {
  httpOnly: true,
  secure: isProduction,
  sameSite: "lax",
};

/**
 * @param {import("express").Response} res
 * @param {string} accessToken
 * @param {string} rawRefreshToken
 */
export function setAuthCookies(res, accessToken, rawRefreshToken) {
  res.cookie(ACCESS_TOKEN_COOKIE, accessToken, {
    ...baseCookie,
    path: ACCESS_COOKIE_PATH,
    maxAge: ACCESS_TOKEN_TTL_MS,
  });
  res.cookie(REFRESH_TOKEN_COOKIE, rawRefreshToken, {
    ...baseCookie,
    path: REFRESH_COOKIE_PATH,
    maxAge: REFRESH_TOKEN_TTL_MS,
  });
}

/**
 * @param {import("express").Response} res
 */
export function clearAuthCookies(res) {
  res.clearCookie(ACCESS_TOKEN_COOKIE, {
    ...baseCookie,
    path: ACCESS_COOKIE_PATH,
  });
  res.clearCookie(REFRESH_TOKEN_COOKIE, {
    ...baseCookie,
    path: REFRESH_COOKIE_PATH,
  });
}
