export type ResetPortal = "admin" | "user";

/** The latest code sent for one portal: when, and how many wrong entries it had. */
export interface ResetCodeState {
  issuedAt: Date;
  wrong: number;
}

/**
 * "Quên mật khẩu" limits for one email, kept for every email asked about (with or without an
 * account) so the answers never reveal which emails exist. The email is stored only as a keyed hash.
 */
export interface PasswordResetGuard {
  key: string;
  windowStartedAt: Date;
  /** Codes sent in this window, both portals together. */
  sent: number;
  admin?: ResetCodeState | null;
  user?: ResetCodeState | null;
  /** TTL: removed once the window and its last code are over. */
  expiresAt: Date;
}
