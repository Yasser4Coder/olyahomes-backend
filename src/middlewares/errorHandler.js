import { env, isProduction } from "../config/env.js";
import { AppError } from "../utils/AppError.js";

/**
 * @param {unknown} err
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {import('express').NextFunction} _next
 */
export function errorHandler(err, req, res, _next) {
  const status =
    err instanceof AppError
      ? err.statusCode
      : err?.name === "SequelizeValidationError"
        ? 400
        : err?.name === "SequelizeUniqueConstraintError"
          ? 409
          : 500;

  if (status === 500) {
    console.error("[api] unhandled error", req.method, req.originalUrl || req.url, err);
  }

  const payload = {
    error: true,
    message:
      status === 500 && isProduction
        ? "Internal server error"
        : err?.message || "Unexpected error",
  };

  if (!isProduction && status === 500) {
    payload.stack = err?.stack;
  }

  if (err instanceof AppError && err.code) {
    payload.code = err.code;
  }

  if (err instanceof AppError && err.details !== undefined) {
    payload.details = err.details;
  }

  if (env.nodeEnv !== "production" && err?.errors) {
    payload.details = payload.details ?? err.errors;
  }

  res.status(status).json(payload);
}
