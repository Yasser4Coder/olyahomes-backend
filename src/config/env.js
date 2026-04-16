import dotenv from "dotenv";

dotenv.config();

function optional(name, defaultValue = undefined) {
  const v = process.env[name];
  return v === undefined || v === "" ? defaultValue : v;
}

/** @type {boolean} */
export const isProduction = process.env.NODE_ENV === "production";

const databaseUrl = optional("DATABASE_URL");
const dbName = optional("DB_NAME");
const dbUser = optional("DB_USER");

if (!databaseUrl && (!dbName || !dbUser)) {
  throw new Error(
    "Set DATABASE_URL or both DB_NAME and DB_USER (and DB_PASSWORD / DB_HOST as needed).",
  );
}

export const env = {
  nodeEnv: optional("NODE_ENV", "development"),
  port: Number(optional("PORT", "4000")) || 4000,
  corsOrigin: optional("CORS_ORIGIN", "http://localhost:3000"),
  databaseUrl,
  dbHost: optional("DB_HOST", "127.0.0.1"),
  dbPort: Number(optional("DB_PORT", "3306")) || 3306,
  /** Set when not using DATABASE_URL */
  dbName: dbName || null,
  dbUser: dbUser || null,
  dbPassword: optional("DB_PASSWORD", ""),
  jwtAccessSecret: optional("JWT_ACCESS_SECRET"),
  /** Reserved for future signed refresh tokens; opaque refresh + DB hash is used today. */
  jwtRefreshSecret: optional("JWT_REFRESH_SECRET"),
  googleClientId: optional("GOOGLE_CLIENT_ID", ""),
  googleClientSecret: optional("GOOGLE_CLIENT_SECRET", ""),
  googleCallbackUrl: optional("GOOGLE_CALLBACK_URL", ""),
  /** Post-OAuth and marketing redirects (first entry if CORS lists several origins). */
  frontendUrl: optional("FRONTEND_URL"),
  dbSync: optional("DB_SYNC", "false") === "true",
  /** Stripe Checkout + webhooks (optional until configured). */
  stripeSecretKey: optional("STRIPE_SECRET_KEY", ""),
  stripeWebhookSecret: optional("STRIPE_WEBHOOK_SECRET", ""),
  /** Optional: send booking confirmation after successful payment (SMTP). */
  smtpHost: optional("SMTP_HOST", ""),
  smtpPort: Number(optional("SMTP_PORT", "587")) || 587,
  smtpSecure: optional("SMTP_SECURE", "false") === "true",
  smtpUser: optional("SMTP_USER", ""),
  smtpPass: optional("SMTP_PASS", ""),
  mailFrom: optional("MAIL_FROM", "info@olyaholidayhomes.com"),
  /** Receipt branding (PDF). */
  receiptCompanyName: optional("RECEIPT_COMPANY_NAME", "Olya Holiday Homes"),
  /** Optional absolute path to a PNG/JPG logo to embed in receipt PDFs. */
  receiptLogoPath: optional("RECEIPT_LOGO_PATH", ""),
  /** Public site for Stripe success/cancel URLs (defaults to frontendBaseUrl). */
  publicSiteUrl: optional("PUBLIC_SITE_URL", ""),
  /**
   * Unpaid `pending_payment` bookings older than this many minutes are auto-cancelled (frees dates).
   * Clamped to 1–1440; default 30.
   */
  bookingPaymentTimeoutMinutesRaw: optional("BOOKING_PAYMENT_TIMEOUT_MINUTES", "30"),
};

/** First origin from CORS_ORIGIN for OAuth redirects when FRONTEND_URL unset. */
function defaultFrontendUrl() {
  const raw = optional("CORS_ORIGIN", "http://localhost:3000");
  return raw.split(",")[0].trim() || "http://localhost:3000";
}

env.frontendBaseUrl = env.frontendUrl || defaultFrontendUrl();
env.publicSiteBaseUrl = (env.publicSiteUrl || env.frontendBaseUrl || "").replace(/\/$/, "");

{
  const n = Number.parseInt(String(env.bookingPaymentTimeoutMinutesRaw), 10);
  env.bookingPaymentTimeoutMinutes = Number.isFinite(n) ? Math.min(1440, Math.max(1, n)) : 30;
}
delete env.bookingPaymentTimeoutMinutesRaw;

if (isProduction && env.dbSync) {
  throw new Error("DB_SYNC must not be enabled in production");
}

if (isProduction && !env.jwtAccessSecret) {
  throw new Error("JWT_ACCESS_SECRET is required in production");
}
