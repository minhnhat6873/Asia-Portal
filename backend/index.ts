import "dotenv/config";

import cookieParser from "cookie-parser";
import { requireCsrfProtection } from "./src/middlewares/csrf.middleware";
import cors from "cors";
import express, { type Request, type Response } from "express";
import mongoSanitize from "express-mongo-sanitize";
import rateLimit from "express-rate-limit";
import helmet from "helmet";

import { connectDatabase } from "./src/config/database.config";
import {
  isAllowedCorsOrigin,
  securityConfig,
} from "./src/config/security.config";
import { globalErrorHandler } from "./src/middlewares/error.middleware";
import routes from "./src/routes/index.route";
import { startMeetingBookingArchiveJob } from "./src/jobs/meeting-booking-archive.job";
import { startMeetingBookingReminderJob } from "./src/jobs/meeting-booking-reminder.job";
import { startTinyMceImageCleanupJob } from "./src/jobs/tinyMceImageCleanup.job";
import { startMediaExpiryJob } from "./src/jobs/media-expiry.job";
import { startVehicleBookingReminderJob } from "./src/jobs/vehicle-booking-reminder.job";
import { isAuthCookieSecure } from "./src/config/auth.config";
import { adminAccountRepository } from "./src/repositories/admin/account.repository";

const app = express();
const port = Number(process.env.PORT) || 4000;

app.disable("x-powered-by");
if (securityConfig.trustProxyHops > 0) {
  app.set("trust proxy", securityConfig.trustProxyHops);
}

app.use(helmet({ contentSecurityPolicy: false }));
app.use(
  cors({
    origin(origin, callback) {
      if (isAllowedCorsOrigin(origin)) {
        callback(null, true);
        return;
      }

      callback(new Error("CORS_ORIGIN_NOT_ALLOWED"));
    },
    credentials: true,
    methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With"],
    maxAge: 60 * 60,
  }),
);

app.use(
  rateLimit({
    windowMs: securityConfig.rateLimitWindowMs,
    limit: securityConfig.rateLimitMax,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    // Admin routes have dedicated limits keyed by account. Keeping them in the
    // public IP bucket would log out an active user after normal dashboard use.
    skip: (request) => request.path === "/health" || request.path.startsWith("/admin/"),
    message: {
      success: false,
      message: "Bạn đã gửi quá nhiều yêu cầu, vui lòng thử lại sau.",
    },
  }),
);

app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));
app.use(cookieParser());

app.use((request, _response, next) => {
  if (request.body) mongoSanitize.sanitize(request.body);
  if (request.params) mongoSanitize.sanitize(request.params);
  next();
});

app.use("/admin", requireCsrfProtection);
app.use(routes);

app.use((_request: Request, response: Response) => {
  response.status(404).json({
    success: false,
    message: "Không tìm thấy API",
  });
});

app.use(globalErrorHandler);

async function startServer(): Promise<void> {
  await connectDatabase();
  // Accounts made before usernames existed sign in with their email (no-op afterwards).
  const filled = await adminAccountRepository.fillMissingUsernames();
  if (filled.modifiedCount) console.log(`Đã gán tên đăng nhập = email cho ${filled.modifiedCount} tài khoản.`);
  if (process.env.NODE_ENV === "production" && !isAuthCookieSecure()) {
    console.warn("⚠ AUTH_COOKIE_SECURE=false trên production: cookie đăng nhập có thể đi qua http. Đặt AUTH_COOKIE_SECURE=true khi web chạy https.");
  }
  startMeetingBookingArchiveJob();
  startMeetingBookingReminderJob();
  startTinyMceImageCleanupJob();
  startMediaExpiryJob();
  startVehicleBookingReminderJob();

  app.listen(port, () => {
    console.log(`Asia API đang chạy tại http://localhost:${port}`);
  });
}

void startServer();

export default app;
