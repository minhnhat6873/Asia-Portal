/** One admin-portal account's link to an authenticator app (two-step sign-in). */
export interface AdminMfa {
  accountId: string;
  /** AES-GCM encrypted base32 secret (utils/auth/mfaSecrets.ts). */
  secretEnc: string;
  /** Name the person gave the phone, e.g. "iPhone 15 của Nhật". */
  deviceName: string;
  linkedAt: Date;
  /** Last accepted 30-second step: the same code cannot be used twice. */
  lastUsedStep: number | null;
  recoveryCodes: { hash: string; usedAt: Date | null }[];
  /** A new phone being linked ("Đổi điện thoại"), until its first code is confirmed. */
  pending?: { secretEnc: string; expiresAt: Date } | null;
}

/** Sign-in step 2: password was right, the authenticator code is still missing. */
export interface AdminMfaChallenge {
  tokenHash: string;
  accountId: string;
  /** Account authVersion at step 1: a password change in between cancels the challenge. */
  authVersion: number;
  rememberMe: boolean;
  /** First sign-in without a linked phone: the secret shown as a QR code. */
  setupSecretEnc: string | null;
  expiresAt: Date;
  ipAddress?: string;
  userAgent?: string;
}

/**
 * Wrong authenticator codes of one account, same rounds as wrong passwords
 * (login-guard.config.ts). Kept apart from the password counter: a correct password does
 * not clear it, only a correct code (or 24 hours without a wrong one) does.
 */
export interface AdminMfaGuard {
  accountId: string;
  count: number;
  level: number;
  waitUntil: Date | null;
  lastFailedAt: Date | null;
}

export interface AdminMfaStatus {
  enabled: boolean;
  deviceName: string;
  linkedAt: Date | null;
  recoveryCodesLeft: number;
}
