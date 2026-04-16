import path from "path";
import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import passport from "passport";
import rateLimit from "express-rate-limit";
import { env, isProduction } from "./config/env.js";
import { stripeWebhook } from "./controllers/stripeWebhook.controller.js";
import apiRoutes from "./routes/index.js";
import { notFoundHandler } from "./middlewares/notFound.js";
import { errorHandler } from "./middlewares/errorHandler.js";

export function createApp() {
  const app = express();

  app.set("trust proxy", 1);
  app.disable("x-powered-by");

  /** Before helmet: avoids CORP `same-origin` on files, which blocks `<img src>` from the Next app on another port/host. */
  app.use("/uploads", express.static(path.join(process.cwd(), "uploads")));

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: "cross-origin" },
    }),
  );
  app.use(
    cors({
      origin(origin, cb) {
        const allowed = env.corsOrigin
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
        if (!isProduction) {
          cb(null, true);
          return;
        }
        if (!origin || allowed.includes(origin)) {
          cb(null, true);
          return;
        }
        cb(null, false);
      },
      credentials: true,
    }),
  );

  app.use(cookieParser());
  app.use(passport.initialize());

  /** Stripe webhook must see the raw body for signature verification. */
  app.post(
    "/api/v1/payments/stripe/webhook",
    express.raw({ type: "application/json" }),
    (req, res, next) => {
      Promise.resolve(stripeWebhook(req, res, next)).catch(next);
    },
  );

  app.use(express.json({ limit: "1mb" }));
  app.use(
    rateLimit({
      windowMs: 15 * 60 * 1000,
      max: isProduction ? 400 : 5000,
      standardHeaders: true,
      legacyHeaders: false,
    }),
  );

  app.use("/api", apiRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
