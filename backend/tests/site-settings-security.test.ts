import { authSessionRepository } from "../src/repositories/admin/auth-session.repository";
import express from "express";
import cookieParser from "cookie-parser";
import jwt from "jsonwebtoken";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import routes from "../src/routes/index.route";
import { globalErrorHandler } from "../src/middlewares/error.middleware";
import { adminAccountRepository } from "../src/repositories/admin/account.repository";
import { permissionGroupRepository } from "../src/repositories/admin/permission-group.repository";
import { AUTH_COOKIE_NAME } from "../src/config/auth.config";

// Public settings are read-only and carry nothing but the self-registration switch.
// The old admin switch for the WANA menu is gone, so its endpoint must not answer.
describe("public site settings", () => {
  const id = "507f1f77bcf86cd799439011";
  let server: Server;
  let url: string;
  let token: string;
  const originalSecret = process.env.JWT_SECRET;
  const originalRegistration = process.env.USER_REGISTRATION_ENABLED;

  beforeAll(async () => {
    process.env.JWT_SECRET = "site-settings-http-test-secret";
    delete process.env.USER_REGISTRATION_ENABLED;
    token = jwt.sign({ sub: id, role: "admin", tokenType: "access", sid: "test-session", version: 0 }, process.env.JWT_SECRET, { expiresIn: "1h" });
    jest.spyOn(authSessionRepository, "findActive").mockResolvedValue({ authVersion: 0 } as never);
    jest.spyOn(adminAccountRepository, "findActiveById").mockResolvedValue({ _id: id, name: "QA Admin", email: "qa@asiafnb.com", role: "admin", status: "active", permissionGroupIds: [] } as never);
    jest.spyOn(permissionGroupRepository, "findActiveByIds").mockResolvedValue([{ actions: ["dashboard:view"] }] as never);
    const app = express();
    app.use(express.json()); app.use(cookieParser()); app.use(routes); app.use(globalErrorHandler);
    server = app.listen(0, "127.0.0.1");
    await new Promise<void>((resolve) => server.on("listening", resolve));
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(async () => {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    jest.restoreAllMocks();
    if (originalSecret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = originalSecret;
    if (originalRegistration === undefined) delete process.env.USER_REGISTRATION_ENABLED; else process.env.USER_REGISTRATION_ENABLED = originalRegistration;
  });
  const call = (path: string, method = "GET", authenticated = false) => fetch(`${url}${path}`, {
    method, headers: { "Content-Type": "application/json", ...(authenticated ? { Cookie: `${AUTH_COOKIE_NAME}=${token}` } : {}) },
    ...(method === "GET" ? {} : { body: JSON.stringify({ internalSystemsEnabled: true }) }),
  });

  it("answers anonymous visitors with only the registration switch and no caching", async () => {
    const response = await call("/user/site-settings");
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect((await response.json()).data).toEqual({ userRegistrationEnabled: false });
  });
  it("exposes no public write endpoint", async () => {
    expect((await call("/user/site-settings", "PATCH")).status).toBe(404);
  });
  it("no longer serves the removed admin settings endpoint", async () => {
    expect((await call("/admin/site-settings", "GET", true)).status).toBe(404);
    expect((await call("/admin/site-settings", "PATCH", true)).status).toBe(404);
  });
});
