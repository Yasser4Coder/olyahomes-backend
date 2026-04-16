import nodemailer from "nodemailer";
import { env } from "../config/env.js";
import { buildBookingPaymentReceiptPdf } from "./bookingReceiptPdf.service.js";

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * HTML confirmation after Stripe marks booking paid (webhook).
 * @param {{
 *   guestName: string;
 *   guestEmail: string;
 *   bookingRef: string;
 *   propertyName: string;
 *   checkIn: string;
 *   checkOut: string;
 *   totalAed: string;
 *   propertyAddress: string;
 * }} p
 */
export function buildBookingConfirmationHtml(p) {
  const name = escapeHtml(p.guestName);
  const ref = escapeHtml(p.bookingRef);
  const prop = escapeHtml(p.propertyName);
  const ci = escapeHtml(p.checkIn);
  const co = escapeHtml(p.checkOut);
  const total = escapeHtml(p.totalAed);
  const addr = escapeHtml(p.propertyAddress);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Booking confirmed</title>
</head>
<body style="margin:0;padding:0;background:#f4f1ea;font-family:Georgia,'Times New Roman',serif;color:#2a241c;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f4f1ea;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;background:#ffffff;border-radius:20px;overflow:hidden;box-shadow:0 20px 50px rgba(44,36,25,0.12);border:1px solid rgba(44,36,25,0.08);">
          <tr>
            <td style="background:linear-gradient(135deg,#c9a227 0%,#8b6914 100%);padding:28px 32px;text-align:center;">
              <p style="margin:0;font-size:11px;letter-spacing:0.22em;text-transform:uppercase;color:rgba(255,255,255,0.85);font-family:system-ui,sans-serif;">Olya Holiday Homes</p>
              <h1 style="margin:12px 0 0;font-size:26px;font-weight:600;color:#fff;line-height:1.2;">Your booking is confirmed</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:32px 32px 8px;font-size:17px;line-height:1.65;">
              <p style="margin:0 0 16px;">Hello ${name},</p>
              <p style="margin:0 0 20px;">Your stay is booked and paid. Here are your details:</p>
            </td>
          </tr>
          <tr>
            <td style="padding:0 32px 24px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#fdfbf7;border-radius:14px;border:1px solid rgba(44,36,25,0.1);">
                <tr>
                  <td style="padding:20px 22px;font-family:system-ui,sans-serif;font-size:14px;line-height:1.6;">
                    <p style="margin:0 0 12px;font-size:11px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#8b7355;">Booking</p>
                    <p style="margin:0;"><strong>Booking ID:</strong> ${ref}</p>
                    <p style="margin:8px 0 0;"><strong>Property:</strong> ${prop}</p>
                    <p style="margin:8px 0 0;"><strong>Check-in:</strong> ${ci}</p>
                    <p style="margin:8px 0 0;"><strong>Check-out:</strong> ${co}</p>
                    <p style="margin:8px 0 0;"><strong>Total paid:</strong> ${total} AED</p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:0 32px 24px;font-size:15px;line-height:1.65;">
              <p style="margin:0 0 12px;font-family:system-ui,sans-serif;font-size:13px;color:#5c5346;">
                <span style="display:inline-block;margin-right:6px;">&#128274;</span>
                Your payment was processed securely with <strong>Stripe</strong>.
              </p>
              <p style="margin:16px 0 6px;font-weight:600;">Property address</p>
              <p style="margin:0;color:#4a4338;">${addr}</p>
              <p style="margin:20px 0 6px;font-weight:600;">Contact</p>
              <p style="margin:0;">
                <a href="mailto:info@olyaholidayhomes.com" style="color:#8b6914;font-weight:600;">info@olyaholidayhomes.com</a>
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:0 32px 28px;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#fff9ee;border-radius:12px;border:1px solid rgba(201,162,39,0.35);">
                <tr>
                  <td style="padding:18px 20px;font-family:system-ui,sans-serif;font-size:13px;line-height:1.55;color:#4a4338;">
                    <p style="margin:0 0 8px;font-weight:700;color:#6b5a2a;">Cancellation policy</p>
                    <ul style="margin:0;padding-left:18px;">
                      <li style="margin-bottom:6px;">Full refund if canceled <strong>48 hours</strong> before check-in.</li>
                      <li style="margin-bottom:6px;"><strong>50%</strong> refund if canceled <strong>24 hours</strong> before check-in.</li>
                      <li>No refund after that window.</li>
                    </ul>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:0 32px 36px;font-size:15px;line-height:1.65;">
              <p style="margin:0;">If you have questions, reply to this email or contact us anytime.</p>
              <p style="margin:20px 0 0;">We wish you a pleasant stay.</p>
              <p style="margin:8px 0 0;font-weight:600;color:#2a241c;">Olya Holiday Homes Team</p>
            </td>
          </tr>
          <tr>
            <td style="padding:16px 32px;background:#f4f1ea;text-align:center;font-family:system-ui,sans-serif;font-size:11px;color:#8a8278;">
              This message was sent because a payment completed for your booking.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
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
 * @param {{ booking: import("sequelize").Model; property: import("sequelize").Model|null; guest: import("sequelize").Model|null }} ctx
 */
export async function sendBookingPaidConfirmationEmail({ booking, property, guest }) {
  const to = guest?.email;
  if (!to) {
    console.warn("booking email: no guest email");
    return;
  }

  const guestName = guest?.fullName || to.split("@")[0] || "Guest";
  const html = buildBookingConfirmationHtml({
    guestName,
    guestEmail: to,
    bookingRef: String(booking.bookingRef),
    propertyName: property?.title || "Your stay",
    checkIn: String(booking.checkIn),
    checkOut: String(booking.checkOut),
    totalAed: booking.totalAmount != null ? String(booking.totalAmount) : "—",
    propertyAddress: property?.location || "See listing for address details.",
  });

  const receiptPdf = await buildBookingPaymentReceiptPdf({
    bookingRef: String(booking.bookingRef),
    propertyName: property?.title || "Your stay",
    propertyAddress: property?.location || "See listing for address details.",
    checkIn: String(booking.checkIn),
    checkOut: String(booking.checkOut),
    totalAmount: booking.totalAmount != null ? String(booking.totalAmount) : "0",
    guestName,
    guestEmail: to,
    issuedAtIso: new Date().toISOString(),
    paymentProvider: "Stripe",
  });

  const transport = getTransport();
  if (!transport) {
    console.info("booking email: SMTP not configured; skipping send");
    return;
  }

  await transport.sendMail({
    from: env.mailFrom,
    to,
    subject: `Booking confirmed — ${property?.title || "Your stay"} (${booking.bookingRef})`,
    html,
    attachments: [
      {
        filename: `Olya-Receipt-${booking.bookingRef}.pdf`,
        content: receiptPdf,
        contentType: "application/pdf",
      },
    ],
  });
}
