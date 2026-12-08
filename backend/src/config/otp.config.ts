export const OTP_EXPIRY_MS = 180_000;
export const OTP_RESEND_COOLDOWN_MS = 60_000;
export const MAX_OTP_ATTEMPTS = 5;
export const MAX_RESEND_COUNT = 3;
export const MAX_PENDING_PER_EMAIL = 3;

/**
 * "Quên mật khẩu", per email (both portals together): at most this many codes in the window,
 * counted the same way whether or not the email has an account. A successful reset starts over.
 */
export const RESET_CODES_PER_WINDOW = 5;
export const RESET_WINDOW_MS = 2 * 60 * 60 * 1000;
