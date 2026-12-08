import { createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, randomBytes, randomInt } from "crypto";

import { AppError } from "../errors/AppError";

/**
 * Keys for two-step sign-in, derived from OTP_SECRET (already required by the server), so
 * no new setting is needed. If OTP_SECRET is ever changed, stored authenticator links can
 * no longer be read: everyone links their phone again (`yarn mfa:reset --all`).
 */
function key(purpose: "totp-secret" | "recovery-code"): Buffer {
  const secret = process.env.OTP_SECRET?.trim();
  if (!secret) throw new AppError(500, "Máy chủ chưa cấu hình OTP_SECRET");
  return Buffer.from(hkdfSync("sha256", secret, "asia-portal-mfa", purpose, 32));
}

/** The authenticator secret is stored encrypted (AES-256-GCM), never as plain text. */
export function encryptTotpSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key("totp-secret"), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64"), cipher.getAuthTag().toString("base64"), data.toString("base64")].join(":");
}

export function decryptTotpSecret(stored: string): string {
  const [version, iv, tag, data] = stored.split(":");
  if (version !== "v1" || !iv || !tag || !data) throw new AppError(500, "Dữ liệu xác thực 2 bước không hợp lệ.");
  try {
    const decipher = createDecipheriv("aes-256-gcm", key("totp-secret"), Buffer.from(iv, "base64"));
    decipher.setAuthTag(Buffer.from(tag, "base64"));
    return Buffer.concat([decipher.update(Buffer.from(data, "base64")), decipher.final()]).toString("utf8");
  } catch {
    throw new AppError(500, "Không đọc được liên kết xác thực 2 bước. Vui lòng nhờ quản trị viên đặt lại.");
  }
}

// No 0/O, 1/I/L: easy to read off paper.
const RECOVERY_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const RECOVERY_CODE_COUNT = 10;

/** "ABCD-EFGH": shown once, only their hashes are kept. */
export function generateRecoveryCodes(count = RECOVERY_CODE_COUNT): string[] {
  return Array.from({ length: count }, () => {
    const chars = Array.from({ length: 8 }, () => RECOVERY_ALPHABET[randomInt(RECOVERY_ALPHABET.length)]).join("");
    return `${chars.slice(0, 4)}-${chars.slice(4)}`;
  });
}

/** Case, spaces and dashes do not matter when typing a recovery code. */
export function normalizeRecoveryCode(code: string): string {
  return code.toUpperCase().replace(/[\s-]/g, "");
}

export function looksLikeRecoveryCode(code: string): boolean {
  return /^[A-Z0-9]{8}$/.test(normalizeRecoveryCode(code)) && !/^\d+$/.test(normalizeRecoveryCode(code));
}

export function hashRecoveryCode(code: string): string {
  return createHmac("sha256", key("recovery-code")).update(normalizeRecoveryCode(code)).digest("hex");
}

/** Sign-in step 2 is reached with a random token; only its hash is stored. */
export function newChallengeToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: hashChallengeToken(token) };
}

export function hashChallengeToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
