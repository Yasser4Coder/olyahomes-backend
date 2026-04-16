import { asyncHandler } from "../utils/asyncHandler.js";
import { AppError } from "../utils/AppError.js";
import { ContactMessage } from "../models/index.js";
import { CONTACT_MESSAGE_KINDS } from "../models/contactMessage.model.js";

function clean(s) {
  return typeof s === "string" ? s.trim() : "";
}

function isEmail(s) {
  const v = clean(s).toLowerCase();
  return v && v.includes("@") && v.includes(".") && v.length <= 254;
}

export const submitContactMessage = asyncHandler(async (req, res) => {
  const body = req.body && typeof req.body === "object" ? req.body : {};
  const kind = clean(body.kind) || CONTACT_MESSAGE_KINDS.GUEST_SUPPORT;
  if (!Object.values(CONTACT_MESSAGE_KINDS).includes(kind)) {
    throw new AppError("Invalid kind", 400);
  }

  const name = clean(body.name);
  const email = clean(body.email);
  const phone = clean(body.phone) || null;
  const company = clean(body.company) || null;
  const subject = clean(body.subject) || null;
  const bookingRef = clean(body.bookingRef) || null;
  const message = clean(body.message);

  if (!name) throw new AppError("Name is required", 400);
  if (!isEmail(email)) throw new AppError("Valid email is required", 400);
  if (!message || message.length < 10) throw new AppError("Message must be at least 10 characters", 400);

  const row = await ContactMessage.create({
    kind,
    name,
    email,
    phone,
    company,
    subject,
    bookingRef,
    message,
    metadata: {
      userAgent: req.headers["user-agent"] || null,
      ip: req.ip || null,
      source: "contact_page",
    },
  });

  res.status(201).json({ ok: true, messageId: String(row.id) });
});

