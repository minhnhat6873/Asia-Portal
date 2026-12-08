import { createHmac, randomInt, randomUUID, timingSafeEqual } from "crypto";
import bcrypt from "bcryptjs";
import { deliverResetMail, resetResponse, resetCodeResponse } from "../../utils/otp/reset-privacy";
import { passwordResetGuard } from "./password-reset-guard.service";

import type {
  ResetPasswordWithOtpInput,
  StartPasswordResetInput,
  VerifyPasswordResetOtpInput,
} from "../../interfaces/password-reset-otp.interface";
import { passwordResetOtpRepository } from "../../repositories/admin/password-reset-otp.repository";
import { adminAccountRepository } from "../../repositories/admin/account.repository";
import { emailService } from "../notification/email.service";
import { AppError } from "../../utils/errors/AppError";
import { OTP_EXPIRY_MS, OTP_RESEND_COOLDOWN_MS, MAX_OTP_ATTEMPTS } from "../../config/otp.config";

function getOtpSecret(): string {
  const secret = process.env.OTP_SECRET?.trim();
  if (!secret) throw new AppError(500, "Máy chủ chưa cấu hình bảo mật OTP.");
  return secret;
}

function createOtpCode(): string {
  return randomInt(100_000, 1_000_000).toString();
}

function hashOtp(email: string, code: string, requestId?: string): string {
  return createHmac("sha256", getOtpSecret())
    .update(requestId ? `password-reset:${email.toLowerCase()}:${requestId}:${code}` : `password-reset:${email.toLowerCase()}:${code}`)
    .digest("hex");
}

function isOtpMatch(expectedHash: string, submittedHash: string): boolean {
  const expected = Buffer.from(expectedHash, "hex"), submitted = Buffer.from(submittedHash, "hex");
  return expected.length === submitted.length && timingSafeEqual(expected, submitted);
}

/**
 * Checks the code: the email's code must still be open (password-reset-guard.service.ts), then
 * match. A wrong code, or no code at all for an email without an account, counts the same.
 */
async function assertOtpMatches(email: string, code: string) {
  const now = new Date();
  const state = await passwordResetGuard.assertCodeOpen(email, "admin", now);
  const pending = await passwordResetOtpRepository.findByEmail(email);
  const usable = pending && pending.otpExpiresAt > now && pending.otpAttempts < MAX_OTP_ATTEMPTS;
  if (usable && isOtpMatch(pending.otpHash, hashOtp(email, code, pending.requestId))) return pending;
  if (usable) await passwordResetOtpRepository.incrementAttempts(pending, now);
  return passwordResetGuard.recordWrong(email, "admin", state);
}

const operations = {
  /** "Quên mật khẩu" and "Gửi lại mã" alike: a new code replaces the old one when the rules allow it. */
  async issue(rawEmail: string): Promise<{ email: string; expiresInSeconds: number; resendAfterSeconds: number }> {
    getOtpSecret();
    const email = rawEmail.toLowerCase();
    const now = new Date();
    const { issue, ...times } = await passwordResetGuard.claimCode(email, "admin", now);
    const reply = { email, ...times };
    if (!issue) return reply;
    const account = await adminAccountRepository.findByEmail(email);
    if (!account) return reply;

    const code = createOtpCode(), requestId = randomUUID(), otpHash = hashOtp(email, code, requestId);
    const pending = await passwordResetOtpRepository.reserve({
      email, requestId, otpHash,
      otpExpiresAt: new Date(now.getTime() + OTP_EXPIRY_MS),
      otpAttempts: 0,
      resendAvailableAt: new Date(now.getTime() + OTP_RESEND_COOLDOWN_MS),
      resendCount: 0,
    });
    if (!pending) return reply;

    deliverResetMail(async () => {
      try { await emailService.sendPasswordResetOtp(email, code, account.username); }
      catch (error) {
        await passwordResetOtpRepository.deleteRequest({ email, requestId, otpHash });
        throw error;
      }
    });
    return reply;
  },

  async verify({ email: rawEmail, code }: VerifyPasswordResetOtpInput): Promise<void> {
    await assertOtpMatches(rawEmail.toLowerCase(), code);
  },

  async reset({ email: rawEmail, code, password }: ResetPasswordWithOtpInput): Promise<void> {
    const email = rawEmail.toLowerCase();
    const pending = await assertOtpMatches(email, code);
    // Hash once outside the transaction; retries must not send mail or generate
    // a new credential. Recheck expiry/attempts/generation when consuming.
    const passwordHash = await bcrypt.hash(password, 12);
    await passwordResetOtpRepository.transaction(async (session) => {
      const consumed = await passwordResetOtpRepository.consume(pending, new Date(), session);
      if (!consumed) throw new AppError(400, "Mã OTP đã được sử dụng, thay đổi hoặc hết hạn. Vui lòng yêu cầu mã mới.");
      const account = await adminAccountRepository.findByEmail(email, session);
      if (!account) throw new AppError(404, "Không tìm thấy tài khoản cần đặt lại mật khẩu.");
      const updated = await adminAccountRepository.resetPassword(String(account._id), passwordHash, session, account.email);
      if (!updated) throw new AppError(409, "Tài khoản đã thay đổi. Vui lòng yêu cầu mã mới.");
      // An Admin gốc locked by wrong passwords: proving the mailbox lifts the lock (nobody else could).
      await adminAccountRepository.unlockLoginFailed(account._id, session);
    });
    // The password is changed: a failed clean-up must not turn it into an error.
    await passwordResetGuard.clear(email).catch(() => undefined);
  },
};

export const passwordResetOtpService = {
  start: (data: StartPasswordResetInput) => resetResponse(() => operations.issue(data.email)),
  resend: (email: string) => resetResponse(() => operations.issue(email)),
  verify: (data: VerifyPasswordResetOtpInput) => resetCodeResponse(() => operations.verify(data)),
  reset: (data: ResetPasswordWithOtpInput) => resetCodeResponse(() => operations.reset(data)),
};
