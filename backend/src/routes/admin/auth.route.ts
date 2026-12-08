import { Router } from "express";
import rateLimit from "express-rate-limit";

import {
  changePassword,
  changeEmail,
  requestEmailChangeOtp,
  resendEmailChangeOtp,
  requestPasswordChangeOtp,
  resendPasswordChangeOtp,
  getCurrentAccount,
  login,
  logout,
  refreshLogin,
  requestPasswordResetOtp,
  resendPasswordResetOtp,
  resetPasswordWithOtp,
  verifyPasswordResetOtp,
  verifyMfaLogin,
  getMfaStatus,
  startMfaPhoneChange,
  confirmMfaPhoneChange,
  regenerateMfaRecoveryCodes,
} from "../../controllers/admin/auth.controller";
import { requireAdminAuth } from "../../middlewares/auth.middleware";
import { validateBody, validateQuery } from "../../middlewares/validate.middleware";
import { listSessions, revokeSession, revokeSessions } from "../../controllers/admin/auth-session.controller";
import { listSessionsQuerySchema, revokeSessionQuerySchema, revokeSessionsQuerySchema } from "../../validates/admin/auth-session.validate";
import { securityConfig } from "../../config/security.config";
import {
  changePasswordSchema,
  changeEmailSchema,
  requestEmailChangeOtpSchema,
  resendEmailChangeOtpSchema,
  requestPasswordChangeOtpSchema,
  resendPasswordChangeOtpSchema,
  loginSchema,
  requestPasswordResetOtpSchema,
  resetPasswordWithOtpSchema,
  verifyPasswordResetOtpSchema,
  mfaVerifySchema,
  mfaOwnerCheckSchema,
  mfaPhoneConfirmSchema,
} from "../../validates/admin/auth.validate";

const router = Router();

// Per machine; each account also has its own wrong-password rule (login-guard.service.ts).
const loginLimiter = rateLimit({
  windowMs: securityConfig.rateLimitWindowMs,
  limit: securityConfig.loginRateLimitMax,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: {
    success: false,
    message: "Đăng nhập quá nhiều lần, vui lòng thử lại sau 15 phút",
  },
});

// Per machine; each email also has its own limit (password-reset-guard.service.ts).
const resetLimiter = rateLimit({
  windowMs: securityConfig.rateLimitWindowMs,
  limit: securityConfig.resetRateLimitMax,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Yêu cầu xác thực quá nhiều lần, vui lòng thử lại sau 15 phút",
  },
});

const refreshLimiter = rateLimit({
  windowMs: securityConfig.rateLimitWindowMs,
  limit: securityConfig.refreshRateLimitMax,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Làm mới phiên quá nhiều lần, vui lòng thử lại sau.",
  },
});

const sessionLimiter = rateLimit({
  windowMs: securityConfig.rateLimitWindowMs,
  limit: securityConfig.authenticatedRateLimitMax,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  keyGenerator: (request) => `account:${request.admin!.id}`,
  message: {
    success: false,
    message: "Kiểm tra phiên quá nhiều lần, vui lòng thử lại sau.",
  },
});

// Per machine; each sign-in also allows only a few wrong codes (admin-mfa.service.ts).
const mfaLoginLimiter = rateLimit({
  windowMs: securityConfig.rateLimitWindowMs,
  limit: securityConfig.loginRateLimitMax,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: { success: false, message: "Nhập mã xác thực quá nhiều lần, vui lòng thử lại sau 15 phút" },
});

router.post("/login", loginLimiter, validateBody(loginSchema), login);
router.post("/mfa/verify", mfaLoginLimiter, validateBody(mfaVerifySchema), verifyMfaLogin);
router.post("/forgot-password", resetLimiter, validateBody(requestPasswordResetOtpSchema), requestPasswordResetOtp);
router.post("/forgot-password/verify-otp", resetLimiter, validateBody(verifyPasswordResetOtpSchema), verifyPasswordResetOtp);
router.post("/forgot-password/reset", resetLimiter, validateBody(resetPasswordWithOtpSchema), resetPasswordWithOtp);
router.post("/forgot-password/resend-otp", resetLimiter, validateBody(requestPasswordResetOtpSchema), resendPasswordResetOtp);

router.post("/refresh", refreshLimiter, refreshLogin);
router.post("/logout", logout);
const passwordOtpSendLimiter = rateLimit({
  windowMs: securityConfig.rateLimitWindowMs, limit: 10,
  standardHeaders: "draft-8", legacyHeaders: false,
  keyGenerator: (request) => `password-otp:${request.admin!.id}`,
  message: { success: false, message: "Bạn đã yêu cầu OTP quá nhiều lần. Vui lòng thử lại sau." },
});
const passwordOtpVerifyLimiter = rateLimit({
  windowMs: securityConfig.rateLimitWindowMs, limit: 30,
  standardHeaders: "draft-8", legacyHeaders: false,
  keyGenerator: (request) => `password-verify:${request.admin!.id}`,
  message: { success: false, message: "Bạn đã xác nhận OTP quá nhiều lần. Vui lòng thử lại sau." },
});
router.post("/password/request-otp", requireAdminAuth, passwordOtpSendLimiter, validateBody(requestPasswordChangeOtpSchema), requestPasswordChangeOtp);
router.post("/password/resend-otp", requireAdminAuth, passwordOtpSendLimiter, validateBody(resendPasswordChangeOtpSchema), resendPasswordChangeOtp);
router.patch("/password", requireAdminAuth, passwordOtpVerifyLimiter, validateBody(changePasswordSchema), changePassword);
const emailOtpSendLimiter = rateLimit({
  windowMs: securityConfig.rateLimitWindowMs, limit: 10,
  standardHeaders: "draft-8", legacyHeaders: false,
  keyGenerator: (request) => `email-otp:${request.admin!.id}`,
  message: { success: false, message: "Bạn đã yêu cầu OTP quá nhiều lần. Vui lòng thử lại sau." },
});
const emailOtpVerifyLimiter = rateLimit({
  windowMs: securityConfig.rateLimitWindowMs, limit: 30,
  standardHeaders: "draft-8", legacyHeaders: false,
  keyGenerator: (request) => `email-verify:${request.admin!.id}`,
  message: { success: false, message: "Bạn đã xác nhận OTP quá nhiều lần. Vui lòng thử lại sau." },
});
router.post("/email/request-otp", requireAdminAuth, emailOtpSendLimiter, validateBody(requestEmailChangeOtpSchema), requestEmailChangeOtp);
router.post("/email/resend-otp", requireAdminAuth, emailOtpSendLimiter, validateBody(resendEmailChangeOtpSchema), resendEmailChangeOtp);
router.patch("/email", requireAdminAuth, emailOtpVerifyLimiter, validateBody(changeEmailSchema), changeEmail);
const mfaManageLimiter = rateLimit({
  windowMs: securityConfig.rateLimitWindowMs, limit: 20,
  standardHeaders: "draft-8", legacyHeaders: false,
  keyGenerator: (request) => `mfa-manage:${request.admin!.id}`,
  message: { success: false, message: "Bạn đã thử quá nhiều lần. Vui lòng thử lại sau." },
});
router.get("/mfa", requireAdminAuth, sessionLimiter, getMfaStatus);
router.post("/mfa/change-phone", requireAdminAuth, mfaManageLimiter, validateBody(mfaOwnerCheckSchema), startMfaPhoneChange);
router.post("/mfa/change-phone/confirm", requireAdminAuth, mfaManageLimiter, validateBody(mfaPhoneConfirmSchema), confirmMfaPhoneChange);
router.post("/mfa/recovery-codes", requireAdminAuth, mfaManageLimiter, validateBody(mfaOwnerCheckSchema), regenerateMfaRecoveryCodes);
router.get("/me", requireAdminAuth, sessionLimiter, getCurrentAccount);
router.get("/sessions", requireAdminAuth, sessionLimiter, validateQuery(listSessionsQuerySchema), listSessions);
router.delete("/sessions", requireAdminAuth, sessionLimiter, validateQuery(revokeSessionsQuerySchema), revokeSessions);
router.delete("/sessions/:id", requireAdminAuth, sessionLimiter, validateQuery(revokeSessionQuerySchema), revokeSession);

export default router;
