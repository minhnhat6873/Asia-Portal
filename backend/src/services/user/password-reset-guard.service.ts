import { createHmac } from "crypto";
import type { ResetCodeState, ResetPortal } from "../../interfaces/password-reset-guard.interface";
import { passwordResetGuardRepository as repository } from "../../repositories/admin/password-reset-guard.repository";
import { AppError } from "../../utils/errors/AppError";
import { ResetCodeError } from "../../utils/otp/reset-privacy";
import { MAX_OTP_ATTEMPTS, OTP_EXPIRY_MS, OTP_RESEND_COOLDOWN_MS, RESET_CODES_PER_WINDOW, RESET_WINDOW_MS } from "../../config/otp.config";

/**
 * "Quên mật khẩu" rules, per email (both portals share the count):
 *   - each code: 3 minutes, 5 wrong entries, then it is cancelled;
 *   - a new code: after 60 seconds, or right away once the last one was cancelled; it replaces the old one;
 *   - at most 5 codes in 2 hours from the first one; a successful reset starts over.
 * Kept for every email asked about, with or without an account, so every answer here is the
 * same for both: nobody can find out which emails have an account.
 */
function keyOf(email: string): string {
  const secret = process.env.OTP_SECRET?.trim();
  if (!secret) throw new AppError(500, "Máy chủ chưa cấu hình bảo mật OTP.");
  return createHmac("sha256", secret).update(`password-reset-guard:${email.toLowerCase()}`).digest("hex");
}

export interface ResetCodeTimes { expiresInSeconds: number; resendAfterSeconds: number }

const secondsLeft = (ms: number) => Math.max(0, Math.ceil(ms / 1000));
function timesOf(state: ResetCodeState | null | undefined, now: Date): ResetCodeTimes {
  if (!state) return { expiresInSeconds: 0, resendAfterSeconds: 0 };
  const issued = new Date(state.issuedAt).getTime();
  return {
    expiresInSeconds: secondsLeft(issued + OTP_EXPIRY_MS - now.getTime()),
    resendAfterSeconds: state.wrong >= MAX_OTP_ATTEMPTS ? 0 : secondsLeft(issued + OTP_RESEND_COOLDOWN_MS - now.getTime()),
  };
}

export function waitText(ms: number): string {
  const minutes = Math.max(1, Math.ceil(ms / 60_000));
  const hours = Math.floor(minutes / 60), rest = minutes % 60;
  if (!hours) return `${minutes} phút`;
  return rest ? `${hours} giờ ${rest} phút` : `${hours} giờ`;
}

export const tooManyResetCodes = (until: Date, now: Date) => new AppError(429,
  `Email này đã yêu cầu quá nhiều mã. Vui lòng thử lại sau ${waitText(until.getTime() - now.getTime())} hoặc liên hệ bộ phận IT.`);
export const RESET_CODE_EXPIRED = "Mã xác thực đã hết hạn. Vui lòng bấm \"Gửi lại mã\" để nhận mã mới.";
export const RESET_CODE_USED_UP = `Bạn đã nhập sai ${MAX_OTP_ATTEMPTS} lần nên mã này đã bị hủy. Vui lòng bấm "Gửi lại mã" để nhận mã mới.`;
const codeExpired = () => new ResetCodeError(410, RESET_CODE_EXPIRED);
const codeUsedUp = () => new ResetCodeError(410, RESET_CODE_USED_UP);

export const passwordResetGuard = {
  /**
   * Asked for a code ("Quên mật khẩu" or "Gửi lại mã"). `issue`: send a new one now (it is
   * counted). Not yet during the 60-second wait: the current code stays. Throws 429 once the
   * email used its codes for the 2 hours.
   */
  async claimCode(email: string, portal: ResetPortal, now = new Date()): Promise<ResetCodeTimes & { issue: boolean }> {
    const key = keyOf(email);
    for (let attempt = 0; attempt < 3; attempt++) {
      const guard = await repository.find(key);
      if (!guard || new Date(guard.windowStartedAt).getTime() + RESET_WINDOW_MS <= now.getTime()) {
        const started = await repository.startWindow(key, portal, now, new Date(now.getTime() - RESET_WINDOW_MS),
          new Date(now.getTime() + RESET_WINDOW_MS + OTP_EXPIRY_MS));
        if (started) return { issue: true, ...timesOf(started[portal], now) };
        continue;
      }
      const state = guard[portal];
      if (state && timesOf(state, now).resendAfterSeconds > 0) return { issue: false, ...timesOf(state, now) };
      if (guard.sent >= RESET_CODES_PER_WINDOW) throw tooManyResetCodes(new Date(new Date(guard.windowStartedAt).getTime() + RESET_WINDOW_MS), now);
      const added = await repository.addCode(key, portal, now, { windowStartedAt: guard.windowStartedAt,
        waitedSince: new Date(now.getTime() - OTP_RESEND_COOLDOWN_MS), maxSent: RESET_CODES_PER_WINDOW, maxWrong: MAX_OTP_ATTEMPTS });
      if (added) return { issue: true, ...timesOf(added[portal], now) };
    }
    // Parallel requests took it: answer like the wait.
    return { issue: false, ...timesOf((await repository.find(key))?.[portal], now) };
  },

  /** Before comparing a code: is there one still open for this email? */
  async assertCodeOpen(email: string, portal: ResetPortal, now = new Date()): Promise<ResetCodeState> {
    const state = (await repository.find(keyOf(email)))?.[portal];
    if (!state || timesOf(state, now).expiresInSeconds <= 0) throw codeExpired();
    if (state.wrong >= MAX_OTP_ATTEMPTS) throw codeUsedUp();
    return state;
  },

  /** A wrong code: counts it and says how many entries are left (or that the code is cancelled). */
  async recordWrong(email: string, portal: ResetPortal, state: ResetCodeState): Promise<never> {
    const after = await repository.addWrong(keyOf(email), portal, state.issuedAt, MAX_OTP_ATTEMPTS);
    const left = MAX_OTP_ATTEMPTS - (after?.[portal]?.wrong ?? MAX_OTP_ATTEMPTS);
    if (left <= 0) throw codeUsedUp();
    throw new ResetCodeError(400, `Mã xác thực không đúng. Bạn còn ${left} lần thử.`);
  },

  /** Password changed: the count starts over. */
  clear(email: string) {
    return repository.remove(keyOf(email));
  },
};
