jest.mock("../src/utils/account/accountAvatar", () => ({ resolveAccountAvatar: jest.fn(async () => "") }));

import express from "express";
import cookieParser from "cookie-parser";
import jwt from "jsonwebtoken";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { readFile } from "node:fs/promises";
import path from "node:path";
import routes from "../src/routes/index.route";
import { globalErrorHandler } from "../src/middlewares/error.middleware";
import { adminAccountRepository } from "../src/repositories/admin/account.repository";
import { authSessionRepository } from "../src/repositories/admin/auth-session.repository";
import { permissionGroupRepository } from "../src/repositories/admin/permission-group.repository";
import { privateResourceService } from "../src/services/private-resource.service";

const secret = "private-resource-tests-only-secret";
const id = "507f1f77bcf86cd799439012";
const savedSecret = process.env.JWT_SECRET;
let server: Server;
let origin: string;
let revoked = false;
let version = 0;
let permissions: string[] = [];
const resources = [
  { scope: "user", url: "/user/resources/email-signature", filename: "Chu_ky_email_AChau.html", mime: "text/html", disposition: "inline" },
  { scope: "admin", url: "/admin/resources/employee-template", filename: "Mau_nhap_nhan_vien_AsiaPortal.xlsx", mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", disposition: "attachment" },
] as const;

function token(scope: "user" | "admin", overrides = {}, expiresIn = 600) {
  return jwt.sign({ tokenType: "access", sid: "resource-session", version: 0, ...(scope === "user" ? { aud: "asia-user" } : {}), ...overrides },
    secret, { subject: id, algorithm: "HS256", expiresIn });
}
const cookie = (scope: "user" | "admin", value = token(scope)) => `asia_${scope}_token=${value}`;
const get = (url: string, session = "", method = "GET") => fetch(origin + url, { method, headers: session ? { Cookie: session } : {} });

beforeAll(async () => {
  process.env.JWT_SECRET = secret;
  const app = express();
  app.use(cookieParser(), routes, globalErrorHandler);
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.on("listening", resolve));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

beforeEach(() => {
  revoked = false; version = 0; permissions = ["employees:create"];
  jest.spyOn(console, "error").mockImplementation(() => undefined);
  jest.spyOn(adminAccountRepository, "findActiveById").mockImplementation(() => Promise.resolve({
    _id: id, name: "Resource test", email: "test@example.com", status: "active", role: "manager",
    authVersion: version, permissionGroupIds: ["507f1f77bcf86cd799439013"],
  }) as never);
  jest.spyOn(authSessionRepository, "findActive").mockImplementation(() => Promise.resolve(revoked ? null : {
    sessionId: "resource-session", accountId: id, authVersion: 0, persistent: false,
    expiresAt: new Date(Date.now() + 3600000), lastSeenAt: new Date(),
  }) as never);
  jest.spyOn(permissionGroupRepository, "findActiveByIds").mockImplementation(() => Promise.resolve([{ actions: permissions }]) as never);
  jest.spyOn(privateResourceService, "read");
});

afterEach(() => jest.restoreAllMocks());
afterAll(async () => {
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  if (savedSecret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = savedSecret;
});

describe.each(resources)("$scope private resources", resource => {
  it.each(["missing", "fake", "expired", "revoked", "old-version", "wrong-scope", "refresh-token"])("refuses %s sessions before reading file bytes", async state => {
    let session = cookie(resource.scope);
    if (state === "missing") session = "";
    if (state === "fake") session = cookie(resource.scope, "fake-cookie");
    if (state === "expired") session = cookie(resource.scope, token(resource.scope, {}, -1));
    if (state === "revoked") revoked = true;
    if (state === "old-version") version = 1;
    if (state === "wrong-scope") session = cookie(resource.scope, token(resource.scope === "user" ? "admin" : "user"));
    if (state === "refresh-token") session = cookie(resource.scope, token(resource.scope, { tokenType: "refresh" }));
    const response = await get(resource.url, session);
    expect(response.status).toBe(401);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect((await response.json()).success).toBe(false);
    expect(privateResourceService.read).not.toHaveBeenCalled();
  });

  it("returns the unchanged file only with a valid session", async () => {
    const response = await get(resource.url, cookie(resource.scope));
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain(resource.mime);
    expect(response.headers.get("content-disposition")).toBe(`${resource.disposition}; filename="${resource.filename}"`);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("vary")).toContain("Cookie");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(Buffer.from(await response.arrayBuffer())).toEqual(await readFile(path.resolve("private-assets", resource.filename)));
  });

  it("also rejects unauthenticated HEAD requests", async () => {
    const response = await get(resource.url, "", "HEAD");
    expect(response.status).toBe(401);
    expect(await response.text()).toBe("");
    expect(privateResourceService.read).not.toHaveBeenCalled();
  });

  it("fails closed when the session database cannot be read", async () => {
    jest.mocked(adminAccountRepository.findActiveById).mockRejectedValue(new Error("database unavailable"));
    const response = await get(resource.url, cookie(resource.scope));
    expect(response.status).toBeGreaterThanOrEqual(500);
    expect(privateResourceService.read).not.toHaveBeenCalled();
  });
});

it("requires employee creation permission for the Excel import template", async () => {
  permissions = [];
  const response = await get("/admin/resources/employee-template", cookie("admin"));
  expect(response.status).toBe(403);
  expect(privateResourceService.read).not.toHaveBeenCalled();
});

it("a user-portal login does not grant the admin template", async () => {
  expect((await get("/admin/resources/employee-template", cookie("user"))).status).toBe(401);
  expect(privateResourceService.read).not.toHaveBeenCalled();
});
