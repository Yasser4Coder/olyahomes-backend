import fs from "fs";
import path from "path";
import multer from "multer";
import { randomUUID } from "crypto";

const uploadDir = path.join(process.cwd(), "uploads", "properties");
fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, uploadDir);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase();
    const allowed = [".jpg", ".jpeg", ".png", ".webp", ".gif", ".avif"];
    const mime = (file.mimetype || "").toLowerCase();
    const fromMime =
      mime === "image/png"
        ? ".png"
        : mime === "image/webp"
          ? ".webp"
          : mime === "image/gif"
            ? ".gif"
            : mime === "image/avif"
              ? ".avif"
              : mime === "image/jpeg" || mime === "image/jpg" || mime === "image/pjpeg"
                ? ".jpg"
                : null;
    const safe = allowed.includes(ext) ? ext : fromMime || ".jpg";
    cb(null, `${randomUUID()}${safe}`);
  },
});

const imageFilter = (_req, file, cb) => {
  if (/^image\/(jpeg|jpg|pjpeg|png|webp|gif|avif)$/i.test(file.mimetype || "")) {
    cb(null, true);
  } else {
    cb(new Error("Only JPG, JPEG, PNG, WebP, GIF, or AVIF images are allowed"));
  }
};

export const uploadPropertyImagesMiddleware = multer({
  storage,
  limits: { fileSize: 8 * 1024 * 1024, files: 16 },
  fileFilter: imageFilter,
}).array("images", 16);

/** Single listing card cover — field name `cover`. */
export const uploadPropertyCoverMiddleware = multer({
  storage,
  limits: { fileSize: 8 * 1024 * 1024, files: 1 },
  fileFilter: imageFilter,
}).single("cover");
