import { getAuthCookieOptions, isAuthCookieSecure } from "../src/config/auth.config";

const saved = { secure: process.env.AUTH_COOKIE_SECURE, env: process.env.NODE_ENV };
function set(nodeEnv: string, secure: string | undefined) {
  process.env.NODE_ENV = nodeEnv;
  if (secure === undefined) delete process.env.AUTH_COOKIE_SECURE; else process.env.AUTH_COOKIE_SECURE = secure;
}
afterEach(() => set(saved.env ?? "test", saved.secure));

it("production without AUTH_COOKIE_SECURE still sends Secure cookies", () => {
  set("production", undefined);
  expect(isAuthCookieSecure()).toBe(true);
  expect(getAuthCookieOptions().secure).toBe(true);
  set("production", "");
  expect(isAuthCookieSecure()).toBe(true);
});

it("AUTH_COOKIE_SECURE decides when it is set", () => {
  set("production", "false");
  expect(isAuthCookieSecure()).toBe(false);
  set("development", "true");
  expect(isAuthCookieSecure()).toBe(true);
});

it("development without it keeps plain http working (localhost)", () => {
  set("development", undefined);
  expect(isAuthCookieSecure()).toBe(false);
});
