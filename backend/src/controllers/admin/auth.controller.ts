import { RESET_REQUEST_MESSAGE } from "../../utils/otp/reset-privacy";
import { emailChangeOtpService } from "../../services/admin/email-change-otp.service";
import type { ConfirmEmailChangeInput, RequestEmailChangeInput } from "../../interfaces/email-change-otp.interface";
import type { NextFunction, Request, Response } from "express";

import {
  AUTH_COOKIE_NAME,
  AUTH_REFRESH_COOKIE_NAME,
  getAuthCookieOptions,
  getRememberCookieOptions,
} from "../../config/auth.config";
import type { LoginInput } from "../../interfaces/account.interface";
import type { StartRegistrationInput, VerifyRegistrationOtpInput } from "../../interfaces/pending-registration.interface";
import type {
  ResetPasswordWithOtpInput,
  StartPasswordResetInput,
  VerifyPasswordResetOtpInput,
} from "../../interfaces/password-reset-otp.interface";import { adminAuthService } from "../../services/admin/auth.service";
import { registrationOtpService } from "../../services/user/registration-otp.service";

import { passwordResetOtpService } from "../../services/user/password-reset-otp.service";
import { passwordChangeOtpService } from "../../services/admin/password-change-otp.service";
import { adminMfaService } from "../../services/admin/admin-mfa.service";
import type { ConfirmPasswordChangeInput, RequestPasswordChangeInput } from "../../interfaces/password-change-otp.interface";
function clearAuthCookie(response: Response, name: string): void {
  const options = getAuthCookieOptions();
  response.clearCookie(name, {
    httpOnly: options.httpOnly,
    secure: options.secure,
    sameSite: options.sameSite,
    path: options.path,
  });
}

function setSessionCookies(response: Response, token: string, refreshToken: string | undefined, rememberMe: boolean): void {
  response.cookie(AUTH_COOKIE_NAME, token, getAuthCookieOptions(rememberMe));
  if (refreshToken) {
    response.cookie(AUTH_REFRESH_COOKIE_NAME, refreshToken, rememberMe ? getRememberCookieOptions() : getAuthCookieOptions());
  } else {
    clearAuthCookie(response, AUTH_REFRESH_COOKIE_NAME);
  }
}

/**
 * Sign-in step 1 (password). No cookies yet: the answer is a challenge for the
 * authenticator code (or, the first time, a QR code to link a phone).
 */
export async function login(
  request: Request<unknown, unknown, LoginInput>,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const challenge = await adminMfaService.startLogin(request.body, {
      ipAddress: request.ip, userAgent: request.get("User-Agent"),
    });
    response.setHeader("Cache-Control", "no-store");
    response.status(200).json({
      success: true,
      message: challenge.setupRequired ? "Vui lòng liên kết ứng dụng xác thực." : "Vui lòng nhập mã xác thực.",
      data: challenge,
    });
  } catch (error) {
    next(error);
  }
}

/** Sign-in step 2 (code): the session cookies are set only here. */
export async function verifyMfaLogin(
  request: Request<unknown, unknown, { challengeToken: string; code: string; deviceName?: string }>,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { admin, token, refreshToken, rememberMe, recoveryCodes, usedRecoveryCode, recoveryCodesLeft } = await adminMfaService.verifyLogin(request.body, {
      ipAddress: request.ip, userAgent: request.get("User-Agent"),
    });
    response.setHeader("Cache-Control", "no-store");
    setSessionCookies(response, token, refreshToken, rememberMe);
    response.status(200).json({
      success: true,
      message: "Đăng nhập thành công",
      data: { admin, ...(recoveryCodes ? { recoveryCodes } : {}), ...(usedRecoveryCode ? { usedRecoveryCode, recoveryCodesLeft } : {}) },
    });
  } catch (error) {
    next(error);
  }
}

const sendNoStore = (response: Response, data: unknown, message?: string) => {
  response.setHeader("Cache-Control", "no-store");
  response.status(200).json({ success: true, ...(message ? { message } : {}), data });
};

export async function getMfaStatus(request: Request, response: Response, next: NextFunction): Promise<void> {
  try { sendNoStore(response, await adminMfaService.status(request.admin!.id)); } catch (error) { next(error); }
}

export async function startMfaPhoneChange(request: Request<unknown, unknown, { password: string; code: string }>, response: Response, next: NextFunction): Promise<void> {
  try { sendNoStore(response, await adminMfaService.startPhoneChange(request.admin!, request.body, { ipAddress: request.ip, userAgent: request.get("User-Agent") })); } catch (error) { next(error); }
}

export async function confirmMfaPhoneChange(request: Request<unknown, unknown, { code: string; deviceName?: string }>, response: Response, next: NextFunction): Promise<void> {
  try { sendNoStore(response, await adminMfaService.confirmPhoneChange(request.admin!, request.body, { ipAddress: request.ip, userAgent: request.get("User-Agent") }), "Đã liên kết điện thoại mới. Điện thoại cũ không dùng được nữa."); } catch (error) { next(error); }
}

export async function regenerateMfaRecoveryCodes(request: Request<unknown, unknown, { password: string; code: string }>, response: Response, next: NextFunction): Promise<void> {
  try { sendNoStore(response, await adminMfaService.regenerateRecoveryCodes(request.admin!, request.body, { ipAddress: request.ip, userAgent: request.get("User-Agent") }), "Đã tạo bộ mã khôi phục mới. Các mã cũ không dùng được nữa."); } catch (error) { next(error); }
}

export async function refreshLogin(
  request: Request,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const refreshToken = request.cookies?.[AUTH_REFRESH_COOKIE_NAME] as string | undefined;
    if (!refreshToken) {
      response.status(401).json({ success: false, message: "Bạn cần đăng nhập lại để tiếp tục" });
      return;
    }

    const { admin, token, refreshToken: rotatedToken, persistent, remainingMs } = await adminAuthService.refresh(refreshToken);
    response.setHeader("Cache-Control", "no-store");
    response.cookie(AUTH_COOKIE_NAME, token, getAuthCookieOptions(persistent));
    response.cookie(AUTH_REFRESH_COOKIE_NAME, rotatedToken, persistent ? { ...getRememberCookieOptions(), maxAge: remainingMs } : getAuthCookieOptions());
    response.status(200).json({ success: true, data: admin });
  } catch (error) {
    next(error);
  }
}

export async function logout(request: Request, response: Response, next: NextFunction): Promise<void> {
  try {
    await adminAuthService.logout([request.cookies?.[AUTH_COOKIE_NAME], request.cookies?.[AUTH_REFRESH_COOKIE_NAME]]);
    clearAuthCookie(response, AUTH_COOKIE_NAME);
    clearAuthCookie(response, AUTH_REFRESH_COOKIE_NAME);
    response.setHeader("Cache-Control", "no-store");
    response.status(200).json({ success: true, message: "Đăng xuất thành công" });
  } catch (error) { next(error); }
}

export function getCurrentAccount(request: Request, response: Response): void {
  response.setHeader("Cache-Control", "no-store");
  response.status(200).json({ success: true, data: request.admin });
}

export async function register(
  request: Request<unknown, unknown, StartRegistrationInput>,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const registration = await registrationOtpService.start(request.body);
    response.status(202).json({
      success: true,
      message: "Mã OTP đã được gửi đến email của bạn.",
      data: registration,
    });
  } catch (error) {
    next(error);
  }
}

export async function verifyRegistrationOtp(
  request: Request<unknown, unknown, VerifyRegistrationOtpInput>,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const account = await registrationOtpService.verify(request.body);
    response.status(201).json({
      success: true,
      message: "Xác thực email thành công. Tài khoản đang chờ admin phê duyệt.",
      data: account,
    });
  } catch (error) {
    next(error);
  }
}

export async function resendRegistrationOtp(
  request: Request<unknown, unknown, Pick<VerifyRegistrationOtpInput, "email">>,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const result = await registrationOtpService.resend(request.body.email);
    response.status(200).json({
      success: true,
      message: "Mã OTP mới đã được gửi đến email của bạn.",
      data: result,
    });
  } catch (error) {
    next(error);
  }
}
export async function requestPasswordResetOtp(
  request: Request<unknown, unknown, StartPasswordResetInput>,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const result = await passwordResetOtpService.start(request.body);
    response.status(200).json({
      success: true,
      message: RESET_REQUEST_MESSAGE,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}

export async function verifyPasswordResetOtp(
  request: Request<unknown, unknown, VerifyPasswordResetOtpInput>,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    await passwordResetOtpService.verify(request.body);
    response.status(200).json({ success: true, message: "Mã OTP hợp lệ." });
  } catch (error) {
    next(error);
  }
}

export async function resetPasswordWithOtp(
  request: Request<unknown, unknown, ResetPasswordWithOtpInput>,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    await passwordResetOtpService.reset(request.body);
    response.status(200).json({ success: true, message: "Đặt lại mật khẩu thành công." });
  } catch (error) {
    next(error);
  }
}

export async function resendPasswordResetOtp(
  request: Request<unknown, unknown, StartPasswordResetInput>,
  response: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const result = await passwordResetOtpService.resend(request.body.email);
    response.status(200).json({
      success: true,
      message: RESET_REQUEST_MESSAGE,
      data: result,
    });
  } catch (error) {
    next(error);
  }
}
export async function requestPasswordChangeOtp(request: Request<unknown, unknown, RequestPasswordChangeInput>, response: Response, next: NextFunction): Promise<void> {
  try {
    const data = await passwordChangeOtpService.request(request.admin!.id, request.body);
    response.status(202).json({ success: true, message: "Mã OTP đã được gửi đến email của bạn.", data });
  } catch (error) { next(error); }
}
export async function resendPasswordChangeOtp(request: Request<unknown, unknown, { requestId: string }>, response: Response, next: NextFunction): Promise<void> {
  try {
    const data = await passwordChangeOtpService.resend(request.admin!.id, request.body.requestId);
    response.json({ success: true, message: "Mã OTP mới đã được gửi đến email của bạn.", data });
  } catch (error) { next(error); }
}
export async function changePassword(request: Request<unknown, unknown, ConfirmPasswordChangeInput>, response: Response, next: NextFunction): Promise<void> {
  try {
    await passwordChangeOtpService.confirm(request.admin!.id, request.body);
    clearAuthCookie(response, AUTH_COOKIE_NAME);
    clearAuthCookie(response, AUTH_REFRESH_COOKIE_NAME);
    response.status(200).json({success: true, message: "Đổi mật khẩu thành công."});
  } catch (error) { next(error); }
}

export async function requestEmailChangeOtp(request: Request<unknown, unknown, RequestEmailChangeInput>, response: Response, next: NextFunction): Promise<void> {
  try {
    const data = await emailChangeOtpService.request(request.admin!.id, request.body);
    response.status(202).json({ success: true, message: "Mã OTP đã được gửi đến email mới.", data });
  } catch (error) { next(error); }
}
export async function resendEmailChangeOtp(request: Request<unknown, unknown, { requestId: string }>, response: Response, next: NextFunction): Promise<void> {
  try {
    const data = await emailChangeOtpService.resend(request.admin!.id, request.body.requestId);
    response.json({ success: true, message: "Mã OTP mới đã được gửi đến email mới.", data });
  } catch (error) { next(error); }
}
export async function changeEmail(request: Request<unknown, unknown, ConfirmEmailChangeInput>, response: Response, next: NextFunction): Promise<void> {
  try {
    const data = await emailChangeOtpService.confirm(request.admin!.id, request.body);
    response.status(200).json({ success: true, message: "Đổi email thành công.", data });
  } catch (error) { next(error); }
}
