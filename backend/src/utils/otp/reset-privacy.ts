import { performance } from "node:perf_hooks";
import { setTimeout } from "node:timers/promises";
import { AppError } from "../errors/AppError";

export const RESET_REQUEST_MESSAGE = "Nếu email này có tài khoản phù hợp, bạn sẽ nhận được mã khôi phục mật khẩu.";
export const invalidResetCode = () => new AppError(400, "Mã xác thực không hợp lệ hoặc đã hết hạn.");

/**
 * A code answer that is the same with or without an account (password-reset-guard.service.ts),
 * so it is shown as is. 410: the code is over (expired or used up), a new one may be asked for now.
 */
export class ResetCodeError extends AppError {}

// Cover normal database work without making HTTP latency depend on SMTP latency.
// This reduces timing signals; it does not promise constant-time network responses.
export async function resetResponse<T>(work: () => Promise<T>): Promise<T> {
  const started = performance.now();
  try { return await work(); }
  finally { await setTimeout(Math.max(0, 300 - (performance.now() - started))); }
}

export async function resetCodeResponse<T>(work: () => Promise<T>): Promise<T> {
  return resetResponse(async () => {
    try { return await work(); }
    catch (error) {
      if (error instanceof ResetCodeError) throw error;
      if (error instanceof AppError && [400, 404, 409, 429].includes(error.statusCode)) throw invalidResetCode();
      throw error;
    }
  });
}

// Delivery and generation-aware rollback run independently of the HTTP response.
// Do not log recipient addresses, codes, credentials or raw SMTP errors.
export function deliverResetMail(work: () => Promise<void>): void {
  void work().catch(() => console.error("PASSWORD_RESET_DELIVERY_FAILED"));
}
