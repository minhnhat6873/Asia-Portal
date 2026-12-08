import type { CookieOptions } from "express";

export const AUTH_COOKIE_NAME = "asia_admin_token";
export const AUTH_REFRESH_COOKIE_NAME = "asia_admin_refresh_token";
export const AUTH_TOKEN_LIFETIME_MS = 15 * 60 * 1000;
export const AUTH_REMEMBER_LIFETIME_MS = 3 * 24 * 60 * 60 * 1000;

function parseBoolean(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value.trim() === "") return fallback;
  return value.trim().toLowerCase() === "true";
}

// Self-registration for the user portal. Off unless explicitly enabled: accounts are
// created by administrators. Read per request so changing .env and restarting is enough.
export function isUserRegistrationEnabled(): boolean {
  return parseBoolean(process.env.USER_REGISTRATION_ENABLED, false);
}

/**
 * Sign-in cookies only travel over https ("Secure"). AUTH_COOKIE_SECURE decides; when it is
 * missing, production (NODE_ENV=production) turns it on, so a server set up without that line
 * is still protected. AUTH_COOKIE_SECURE=false is only for a plain-http test (sign-in breaks
 * over http otherwise); the backend warns about it at start in production.
 */
export function isAuthCookieSecure(): boolean {
  return parseBoolean(process.env.AUTH_COOKIE_SECURE, process.env.NODE_ENV === "production");
}

function getBaseCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    secure: isAuthCookieSecure(),
    sameSite: "lax",
    path: "/",
  };
}

// Khi không chọn "Ghi nhớ", cookie sẽ hết hiệu lực khi đóng trình duyệt.
// JWT bên trong vẫn luôn hết hạn sau 15 phút.
export function getAuthCookieOptions(persistent = false): CookieOptions {
  return persistent
    ? { ...getBaseCookieOptions(), maxAge: AUTH_TOKEN_LIFETIME_MS }
    : getBaseCookieOptions();
}

export function getRememberCookieOptions(): CookieOptions {
  return { ...getBaseCookieOptions(), maxAge: AUTH_REMEMBER_LIFETIME_MS };
}
