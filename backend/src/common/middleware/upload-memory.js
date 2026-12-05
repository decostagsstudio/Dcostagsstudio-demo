import multer from "multer";
import { env } from "../../config/env.js";

const allowedMimeTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

export const productImagesUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: Math.max(1, env.imageUploadMaxMb) * 1024 * 1024,
    files: 8,
  },
  fileFilter: (_req, file, callback) => {
    if (!allowedMimeTypes.has(file.mimetype)) {
      const error = new Error("Only JPG, PNG and WEBP product images are allowed.");
      error.statusCode = 400;
      callback(error);
      return;
    }

    callback(null, true);
  },
});

const allowedVideoTypes = new Set(["video/mp4", "video/quicktime", "video/webm"]);

// One video per request; kept in memory only while it is sent to Cloudinary.
export const productVideoUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: Math.max(1, env.videoUploadMaxMb) * 1024 * 1024,
    files: 1,
  },
  fileFilter: (_req, file, callback) => {
    if (!allowedVideoTypes.has(file.mimetype)) {
      const error = new Error("Only MP4, MOV and WEBM product videos are allowed.");
      error.statusCode = 400;
      callback(error);
      return;
    }

    callback(null, true);
  },
});
