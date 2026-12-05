import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config();
dotenv.config({ path: path.resolve(__dirname, "../../.env") });

function required(name) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required env var: ${name}`);
  }
  return value;
}

function parseCorsOrigins(value) {
  const origins = (value || "*")
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);

  if (origins.includes("file://") && !origins.includes("null")) {
    origins.push("null");
  }

  return origins;
}

const nodeEnv = process.env.NODE_ENV || "development";
const corsOrigin = parseCorsOrigins(process.env.CORS_ORIGIN);
const jwtSecret = required("JWT_SECRET");
const cloudinaryCloudName = process.env.CLOUDINARY_CLOUD_NAME || "";
const cloudinaryApiKey = process.env.CLOUDINARY_API_KEY || "";
const cloudinaryApiSecret = process.env.CLOUDINARY_API_SECRET || "";
const cloudinaryEnabled = Boolean(cloudinaryCloudName && cloudinaryApiKey && cloudinaryApiSecret);
const imageUploadMaxMb = Number(process.env.IMAGE_UPLOAD_MAX_MB || 8);
const videoUploadMaxMb = Number(process.env.VIDEO_UPLOAD_MAX_MB || 60);
const orderNotificationWebhookUrl = process.env.ORDER_NOTIFICATION_WEBHOOK_URL || "";
const orderNotificationWebhookSecret = process.env.ORDER_NOTIFICATION_WEBHOOK_SECRET || "";
const orderNotificationToEmail = process.env.ORDER_NOTIFICATION_TO_EMAIL || "";

if (nodeEnv === "production") {
  if (corsOrigin.includes("*")) {
    throw new Error("CORS_ORIGIN must list explicit origins in production.");
  }

  if (jwtSecret === "change_this_secret" || jwtSecret.length < 32) {
    throw new Error("JWT_SECRET must be a strong secret with at least 32 characters in production.");
  }

}

export const env = {
  nodeEnv,
  port: Number(process.env.PORT || 4000),
  host: process.env.HOST || "0.0.0.0",
  corsOrigin,
  databaseUrl: required("DATABASE_URL"),
  jwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "8h",
  trustProxy: ["1", "true", "yes"].includes(String(process.env.TRUST_PROXY || "").toLowerCase()),
  serveFrontend: ["1", "true", "yes"].includes(String(process.env.SERVE_FRONTEND || (nodeEnv === "production" ? "true" : "")).toLowerCase()),
  cloudinary: {
    cloudName: cloudinaryCloudName,
    apiKey: cloudinaryApiKey,
    apiSecret: cloudinaryApiSecret,
    folder: process.env.CLOUDINARY_FOLDER || "dcosta/products",
    enabled: cloudinaryEnabled,
  },
  imageUploadMaxMb: Number.isFinite(imageUploadMaxMb) && imageUploadMaxMb > 0 ? imageUploadMaxMb : 8,
  videoUploadMaxMb: Number.isFinite(videoUploadMaxMb) && videoUploadMaxMb > 0 ? videoUploadMaxMb : 60,
  storePublicUrl: process.env.STORE_PUBLIC_URL || "",
  orderNotifications: {
    webhookUrl: orderNotificationWebhookUrl,
    webhookSecret: orderNotificationWebhookSecret,
    toEmail: orderNotificationToEmail,
    enabled: Boolean(orderNotificationWebhookUrl),
  },
};
