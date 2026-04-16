import fs from "fs";
import PDFDocument from "pdfkit";
import { env } from "../config/env.js";

function safe(s) {
  return String(s ?? "").trim();
}

function moneyAed(amount) {
  const n = Number(amount);
  if (!Number.isFinite(n)) return `${safe(amount)} AED`;
  return `${n.toFixed(2)} AED`;
}

function tryLoadLogoBuffer() {
  const candidates = [];
  const configured = safe(env.receiptLogoPath);
  if (configured) candidates.push(configured);
  // Production-safe default: ship the logo with the backend.
  candidates.push("assets/logo.png");

  for (const p of candidates) {
    try {
      const buf = fs.readFileSync(p);
      if (buf?.length) return buf;
    } catch {
      /* try next */
    }
  }
  return null;
}

/**
 * Pro receipt PDF (buffer) — generated server-side on demand or for email attachment.
 * Uses a Booking.com-style layout with Olya branding (logo optional).
 *
 * @param {{
 *  bookingRef: string;
 *  propertyName: string;
 *  propertyAddress: string;
 *  checkIn: string;
 *  checkOut: string;
 *  nights?: number | null;
 *  totalAmount: string|number;
 *  currency?: string;
 *  guestName: string;
 *  guestEmail: string;
 *  issuedAtIso?: string;
 *  paymentProvider?: string;
 * }} p
 * @returns {Promise<Buffer>}
 */
export function buildBookingPaymentReceiptPdf(p) {
  return new Promise((resolve, reject) => {
    try {
      const companyName = safe(env.receiptCompanyName) || "Olya Holiday Homes";
      const logoBuf = tryLoadLogoBuffer();

      const doc = new PDFDocument({
        size: "A4",
        margins: { top: 48, bottom: 48, left: 48, right: 48 },
        info: {
          Title: `Payment receipt ${safe(p.bookingRef)}`,
          Author: companyName,
          Subject: "Booking payment receipt",
        },
      });

      /** @type {Buffer[]} */
      const chunks = [];
      doc.on("data", (c) => chunks.push(c));
      doc.on("end", () => resolve(Buffer.concat(chunks)));
      doc.on("error", reject);

      const brand = "#0b5cab"; // booking.com-ish blue (brand accent)
      const ink = "#1c2430";
      const muted = "#556274";
      const line = "#d7dde6";
      const soft = "#f3f6fb";

      const pageW = doc.page.width;
      const left = doc.page.margins.left;
      const right = pageW - doc.page.margins.right;
      const contentW = right - left;

      const padX = 18;

      // Header row (logo left, confirmation right)
      const headerY = 48;
      const logoBoxW = 190;
      const logoH = 28;
      if (logoBuf) {
        try {
          doc.image(logoBuf, left, headerY, { fit: [logoBoxW, logoH] });
        } catch {
          /* ignore image failures */
        }
      } else {
        doc
          .fillColor(brand)
          .font("Helvetica-Bold")
          .fontSize(22)
          .text(companyName, left, headerY, { width: logoBoxW });
      }

      doc
        .fillColor(ink)
        .font("Helvetica-Bold")
        .fontSize(14)
        .text("Booking confirmation", left + logoBoxW + 10, headerY + 2, { align: "right", width: contentW - logoBoxW - 10 });

      doc
        .fillColor(muted)
        .font("Helvetica")
        .fontSize(9)
        .text(`CONFIRMATION NUMBER: ${safe(p.bookingRef)}`, left + logoBoxW + 10, headerY + 22, {
          align: "right",
          width: contentW - logoBoxW - 10,
        });

      doc
        .moveTo(left, headerY + 44)
        .lineTo(right, headerY + 44)
        .lineWidth(1)
        .strokeColor(line)
        .stroke();

      // Property + dates strip (no images unless we have them — we don’t)
      const stripY = headerY + 58;
      const stripH = 92;
      doc.rect(left, stripY, contentW, stripH).fillAndStroke("#ffffff", line);

      const colA = left + padX;
      const colB = left + Math.round(contentW * 0.62);
      const y0 = stripY + 14;

      doc.fillColor(ink).font("Helvetica-Bold").fontSize(12).text(safe(p.propertyName) || "Your stay", colA, y0, {
        width: colB - colA - 10,
      });
      doc
        .fillColor(muted)
        .font("Helvetica")
        .fontSize(9)
        .text(`Address: ${safe(p.propertyAddress) || "—"}`, colA, y0 + 18, { width: colB - colA - 10 });

      doc.fillColor(muted).font("Helvetica-Bold").fontSize(9).text("CHECK-IN", colB, y0);
      doc.fillColor(ink).font("Helvetica-Bold").fontSize(14).text(safe(p.checkIn), colB, y0 + 12);

      doc.fillColor(muted).font("Helvetica-Bold").fontSize(9).text("CHECK-OUT", colB + 120, y0);
      doc.fillColor(ink).font("Helvetica-Bold").fontSize(14).text(safe(p.checkOut), colB + 120, y0 + 12);

      doc
        .fillColor(muted)
        .font("Helvetica")
        .fontSize(9)
        .text(`Booking reference: ${safe(p.bookingRef)}`, colA, y0 + 56, { width: colB - colA - 10 });

      // PRICE section (Booking.com style)
      let y = stripY + stripH + 18;
      doc.fillColor(ink).font("Helvetica-Bold").fontSize(12).text("PRICE", left, y);
      y += 12;
      doc.moveTo(left, y).lineTo(right, y).lineWidth(1).strokeColor(line).stroke();
      y += 14;

      const totalLabel = "Final price";
      doc.fillColor(ink).font("Helvetica-Bold").fontSize(11).text(totalLabel, left, y);
      doc.fillColor(ink).font("Helvetica-Bold").fontSize(12).text(moneyAed(p.totalAmount), left, y, {
        align: "right",
        width: contentW,
      });
      y += 18;

      doc
        .fillColor(muted)
        .font("Helvetica")
        .fontSize(9)
        .text("The final price shown is the amount you paid.", left, y, { width: contentW });
      y += 14;

      // Payment information box
      const provider = safe(p.paymentProvider) || "Stripe";
      doc.rect(left, y + 10, contentW, 86).fillAndStroke(soft, line);
      doc.fillColor(ink).font("Helvetica-Bold").fontSize(11).text("Payment information", left + padX, y + 24);
      doc
        .fillColor(muted)
        .font("Helvetica")
        .fontSize(9)
        .text(`Your payment was processed securely using ${provider}.`, left + padX, y + 42, { width: contentW - padX * 2 });
      doc
        .fillColor(muted)
        .font("Helvetica")
        .fontSize(9)
        .text(`Guest: ${safe(p.guestName)} · ${safe(p.guestEmail)}`, left + padX, y + 58, { width: contentW - padX * 2 });
      y += 110;

      // Cancellation policy + contact (only what we have)
      doc.rect(left, y, contentW, 86).fillAndStroke("#ffffff", line);
      doc.fillColor(ink).font("Helvetica-Bold").fontSize(11).text("Cancellation policy", left + padX, y + 14);
      doc
        .fillColor(muted)
        .font("Helvetica")
        .fontSize(9)
        .text("Full refund if canceled 48 hours before check-in.", left + padX, y + 32, { width: contentW - padX * 2 });
      doc
        .fillColor(muted)
        .font("Helvetica")
        .fontSize(9)
        .text("50% refund if canceled 24 hours before check-in. No refund after that.", left + padX, y + 46, {
          width: contentW - padX * 2,
        });
      doc
        .fillColor(muted)
        .font("Helvetica")
        .fontSize(9)
        .text("Contact: info@olyaholidayhomes.com", left + padX, y + 66, { width: contentW - padX * 2 });

      // Small footer meta
      const issuedAt = safe(p.issuedAtIso) || new Date().toISOString();
      doc
        .fillColor(muted)
        .font("Helvetica")
        .fontSize(8)
        .text(`Issued: ${issuedAt.slice(0, 19).replace("T", " ")}Z`, left, doc.page.height - doc.page.margins.bottom - 10, {
          width: contentW,
          align: "right",
        });

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

