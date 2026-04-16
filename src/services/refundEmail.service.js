import nodemailer from "nodemailer";
import { env } from "../config/env.js";

function maskEmail(email) {
  const s = String(email || "").trim();
  const at = s.indexOf("@");
  if (at <= 0) return "***";
  const local = s.slice(0, at);
  const domain = s.slice(at + 1);
  const first = local[0] || "*";
  return `${first}***@${domain || "***"}`;
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function getTransport() {
  if (!env.smtpHost) {
    return null;
  }
  return nodemailer.createTransport({
    host: env.smtpHost,
    port: env.smtpPort,
    secure: env.smtpSecure,
    auth:
      env.smtpUser && env.smtpPass
        ? {
            user: env.smtpUser,
            pass: env.smtpPass,
          }
        : undefined,
  });
}

/**
 * @param {{
 *   guestEmail: string;
 *   guestName: string;
 *   bookingRef: string;
 *   propertyTitle: string;
 *   refundAed: string;
 * }} p
 */
export async function sendRefundInitiatedEmail(p) {
  const transport = getTransport();
  if (!transport) {
    console.info("refund email: SMTP not configured; skipping send");
    return;
  }

  const name = escapeHtml(p.guestName);
  const ref = escapeHtml(p.bookingRef);
  const prop = escapeHtml(p.propertyTitle);
  const amt = escapeHtml(p.refundAed);

  const html = `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"/><meta name="viewport" content="width=device-width, initial-scale=1"/></head>
<body style="margin:0;padding:0;background:#f4f1ea;font-family:system-ui,sans-serif;color:#2a241c;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f4f1ea;padding:32px 16px;">
    <tr><td align="center">
      <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;background:#fff;border-radius:20px;border:1px solid rgba(44,36,25,0.08);">
        <tr><td style="padding:28px 32px;">
          <p style="margin:0;font-size:11px;letter-spacing:0.2em;text-transform:uppercase;color:#8b6914;">Refund update</p>
          <h1 style="margin:12px 0 0;font-size:22px;font-weight:600;">Refund initiated</h1>
          <p style="margin:16px 0 0;line-height:1.55;color:#5c5346;font-size:15px;">Hi ${name},</p>
          <p style="margin:12px 0 0;line-height:1.55;color:#5c5346;font-size:15px;">
            We’ve started a refund of <strong>${amt} AED</strong> for booking <strong>${ref}</strong> (${prop}).
            The money will return to your <strong>original payment method</strong>.
          </p>
          <p style="margin:12px 0 0;line-height:1.55;color:#5c5346;font-size:15px;">
            Refunds often take <strong>5–10 business days</strong> to appear, depending on your bank or card issuer.
          </p>
          <p style="margin:24px 0 0;font-size:13px;color:#8a8278;">Thank you for staying with Olya Holiday Homes.</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;

  await transport.sendMail({
    from: env.mailFrom,
    to: p.guestEmail,
    subject: `Refund initiated — ${p.bookingRef}`,
    html,
  });

  console.log("[refund email] sent:", maskEmail(p.guestEmail), p.bookingRef);
}
