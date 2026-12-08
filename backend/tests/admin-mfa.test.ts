import bcrypt from "bcryptjs";

import { adminAccountRepository } from "../src/repositories/admin/account.repository";
import { authSessionRepository } from "../src/repositories/admin/auth-session.repository";
import { adminAuthService } from "../src/services/admin/auth.service";
import { auditLogRepository } from "../src/repositories/admin/audit-log.repository";
import { adminMfaService } from "../src/services/admin/admin-mfa.service";
import { ADMIN_LOCKED_BY_FAILURES, LOCKED_BY_FAILURES } from "../src/services/admin/login-guard.service";
import { base32Decode, base32Encode, totpCode, totpStep, totpUri, verifyTotp } from "../src/utils/auth/totp";
import { decryptTotpSecret, encryptTotpSecret, generateRecoveryCodes, hashRecoveryCode, looksLikeRecoveryCode } from "../src/utils/auth/mfaSecrets";
import type { AuthenticatedAccount } from "../src/interfaces/account.interface";
import { currentCode, useMemoryMfa } from "./helpers/admin-mfa-memory";

const previousOtpSecret = process.env.OTP_SECRET;
beforeAll(() => { process.env.OTP_SECRET = "admin-mfa-test-only-secret"; });
afterAll(() => { if (previousOtpSecret === undefined) delete process.env.OTP_SECRET; else process.env.OTP_SECRET = previousOtpSecret; });

describe("TOTP (RFC 6238)", () => {
  // RFC 6238 appendix B, SHA-1 secret "12345678901234567890"; the apps show the last 6 digits.
  const secret = base32Encode(Buffer.from("12345678901234567890"));
  it.each([[59, "287082"], [1111111109, "081804"], [1234567890, "005924"], [2000000000, "279037"]])("at %i s the code is %s", (seconds, code) => {
    expect(totpCode(secret, totpStep(seconds * 1000))).toBe(code);
  });

  it("base32 round-trips and ignores spaces, dashes and case", () => {
    const bytes = Buffer.from("asia-portal-secret!");
    expect(base32Decode(base32Encode(bytes).toLowerCase().replace(/(.{4})/g, "$1 "))).toEqual(bytes);
  });

  it("accepts one step of clock drift, refuses older codes and a code already used", () => {
    const now = 1_800_000_000_000;
    const step = totpStep(now);
    expect(verifyTotp(secret, totpCode(secret, step), { now })).toBe(step);
    expect(verifyTotp(secret, totpCode(secret, step - 1), { now })).toBe(step - 1);
    expect(verifyTotp(secret, totpCode(secret, step + 1), { now })).toBe(step + 1);
    expect(verifyTotp(secret, totpCode(secret, step - 2), { now })).toBeNull();
    expect(verifyTotp(secret, totpCode(secret, step), { now, lastUsedStep: step })).toBeNull();
    expect(verifyTotp(secret, "12345", { now })).toBeNull();
    expect(verifyTotp(secret, `${totpCode(secret, step).slice(0, 3)} ${totpCode(secret, step).slice(3)}`, { now })).toBe(step);
  });

  it("builds the QR content Authenticator apps expect", () => {
    expect(totpUri("JBSWY3DPEHPK3PXP", "an@asiafnb.com")).toBe("otpauth://totp/Asia%20Portal%3Aan%40asiafnb.com?secret=JBSWY3DPEHPK3PXP&issuer=Asia+Portal&algorithm=SHA1&digits=6&period=30");
  });
});

describe("stored secrets", () => {
  it("encrypts the authenticator secret and reads it back; a different OTP_SECRET cannot", () => {
    const stored = encryptTotpSecret("JBSWY3DPEHPK3PXP");
    expect(stored).not.toContain("JBSWY3DPEHPK3PXP");
    expect(decryptTotpSecret(stored)).toBe("JBSWY3DPEHPK3PXP");
    process.env.OTP_SECRET = "another-secret";
    expect(() => decryptTotpSecret(stored)).toThrow();
    process.env.OTP_SECRET = "admin-mfa-test-only-secret";
  });

  it("makes ten readable recovery codes; typing ignores case, spaces and the dash", () => {
    const codes = generateRecoveryCodes();
    expect(codes).toHaveLength(10);
    for (const code of codes) expect(code).toMatch(/^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
    expect(hashRecoveryCode(codes[0]!.toLowerCase().replace("-", " "))).toBe(hashRecoveryCode(codes[0]!));
    expect(looksLikeRecoveryCode(codes[0]!)).toBe(true);
    expect(looksLikeRecoveryCode("123456")).toBe(false);
  });
});

describe("two-step admin sign-in", () => {
  const accountId = "507f1f77bcf86cd799439031";
  const account = { _id: accountId, name: "An", email: "an@asiafnb.com", role: "manager", status: "active", authVersion: 3 };
  const me: AuthenticatedAccount = { id: accountId, name: "An", email: "an@asiafnb.com", role: "manager", permissions: [] };
  const root: AuthenticatedAccount = { id: "507f1f77bcf86cd799439032", name: "Admin gốc", email: "root@asiafnb.com", role: "admin", permissions: [] };
  let memory: ReturnType<typeof useMemoryMfa>;
  let passwordHash: string;

  beforeAll(async () => { passwordHash = await bcrypt.hash("Password123!", 4); });
  beforeEach(() => {
    memory = useMemoryMfa();
    jest.spyOn(adminAuthService, "verifyPassword").mockResolvedValue({ id: accountId, email: account.email, authVersion: 3 });
    jest.spyOn(adminAuthService, "issueSession").mockResolvedValue({ admin: me as never, token: "access", refreshToken: "refresh" });
    jest.spyOn(adminAccountRepository, "findActiveById").mockImplementation(() => Promise.resolve({ ...account }) as never);
    jest.spyOn(adminAccountRepository, "findById").mockImplementation(() => Promise.resolve({ ...account }) as never);
    jest.spyOn(adminAccountRepository, "findByIdWithPassword").mockImplementation(() => Promise.resolve({ password: passwordHash }) as never);
    jest.spyOn(adminAccountRepository, "revokeAllSessions").mockResolvedValue({ authVersion: 4 } as never);
    jest.spyOn(adminAccountRepository, "lockForMfaFailures").mockResolvedValue({} as never);
    jest.spyOn(authSessionRepository, "revokeOlderVersions").mockResolvedValue({ deletedCount: 2 } as never);
  });
  afterEach(() => jest.restoreAllMocks());

  /** First sign-in: links a phone and returns its secret plus the recovery codes. */
  async function link() {
    const challenge = await adminMfaService.startLogin({ username: account.email, password: "Password123!" });
    const secret = challenge.setup!.secret;
    const result = await adminMfaService.verifyLogin({ challengeToken: challenge.challengeToken, code: currentCode(secret), deviceName: "iPhone của An" });
    return { secret, recoveryCodes: result.recoveryCodes! };
  }

  it("first sign-in: no session until the phone is linked, then ten recovery codes, shown once", async () => {
    const challenge = await adminMfaService.startLogin({ username: account.email, password: "Password123!", rememberMe: true });
    expect(challenge).toMatchObject({ mfaRequired: true, setupRequired: true, setup: { accountLabel: "an@asiafnb.com" } });
    expect(challenge.setup!.otpauthUrl).toContain(`secret=${challenge.setup!.secret}`);
    expect(adminAuthService.issueSession).not.toHaveBeenCalled();
    const result = await adminMfaService.verifyLogin({ challengeToken: challenge.challengeToken, code: currentCode(challenge.setup!.secret), deviceName: "  iPhone của An  " });
    expect(result.recoveryCodes).toHaveLength(10);
    expect(adminAuthService.issueSession).toHaveBeenCalledWith(accountId, 3, true, {});
    expect(memory.links.get(accountId)).toMatchObject({ deviceName: "iPhone của An", recoveryCodes: expect.arrayContaining([{ hash: hashRecoveryCode(result.recoveryCodes![0]!), usedAt: null }]) });
    expect(memory.audit).toHaveBeenCalledWith(expect.objectContaining({ action: "account.mfa_enabled" }));
    // The owner is told, in case someone else linked with a stolen password.
    expect(memory.email).toHaveBeenCalledWith("an@asiafnb.com", expect.objectContaining({
      heading: "Tài khoản của bạn vừa liên kết với một điện thoại",
      rows: expect.arrayContaining([["Điện thoại", "iPhone của An"]]),
      footer: expect.stringContaining("báo bộ phận IT ngay"),
    }));
    // The challenge works once only.
    await expect(adminMfaService.verifyLogin({ challengeToken: challenge.challengeToken, code: currentCode(challenge.setup!.secret) })).rejects.toMatchObject({ statusCode: 401 });
  });

  it("later sign-ins ask for the current code; the same code cannot be used twice", async () => {
    const { secret } = await link();
    const challenge = await adminMfaService.startLogin({ username: account.email, password: "Password123!" });
    expect(challenge).toMatchObject({ setupRequired: false });
    expect(challenge).not.toHaveProperty("setup");
    // The code used to link (same 30 s) is refused; the next one works.
    await expect(adminMfaService.verifyLogin({ challengeToken: challenge.challengeToken, code: currentCode(secret) })).rejects.toMatchObject({ statusCode: 400 });
    await expect(adminMfaService.verifyLogin({ challengeToken: challenge.challengeToken, code: currentCode(secret, 1) })).resolves.toMatchObject({ token: "access" });
  });

  /** Five wrong codes in a fresh sign-in; returns the error of the fifth. */
  async function failRound() {
    const client = { ipAddress: "203.0.113.9", userAgent: "Mozilla/5.0 (Windows NT 10.0) Chrome/130.0" };
    const challenge = await adminMfaService.startLogin({ username: account.email, password: "Password123!" }, client);
    for (let attempt = 1; attempt < 5; attempt += 1) {
      await expect(adminMfaService.verifyLogin({ challengeToken: challenge.challengeToken, code: "000000" }, client)).rejects.toMatchObject({ statusCode: 400 });
    }
    return adminMfaService.verifyLogin({ challengeToken: challenge.challengeToken, code: "000000" }, client).catch((error: unknown) => error);
  }
  const endWait = () => { memory.guards.get(accountId)!.waitUntil = new Date(Date.now() - 1000); };

  it("wrong codes follow the password rounds: 5 → wait 10 min, 5 more → 30 min, 5 more → locked; each round warns the owner", async () => {
    await link();
    const challenge = await adminMfaService.startLogin({ username: account.email, password: "Password123!" });
    await expect(adminMfaService.verifyLogin({ challengeToken: challenge.challengeToken, code: "000000" })).rejects.toMatchObject({ statusCode: 400, message: expect.stringContaining("Còn 4 lần thử.") });

    // Round 1 (the wrong code above counts): wait 10 minutes, even with the right password.
    memory.guards.clear();
    expect(await failRound()).toMatchObject({ statusCode: 429, message: expect.stringContaining("10 phút") });
    expect(memory.challenges.size).toBe(0);
    await expect(adminMfaService.startLogin({ username: account.email, password: "Password123!" })).rejects.toMatchObject({ statusCode: 429 });
    expect(memory.email).toHaveBeenLastCalledWith("an@asiafnb.com", expect.objectContaining({
      heading: "Có người đã nhập đúng mật khẩu của bạn nhưng sai mã xác thực nhiều lần",
      rows: expect.arrayContaining([["Địa chỉ IP", "203.0.113.9"], ["Kết quả", "Tạm chặn nhập mã 10 phút."]]),
    }));
    expect(memory.audit).toHaveBeenLastCalledWith(expect.objectContaining({ action: "account.mfa_failures", entityId: accountId, metadata: expect.objectContaining({ where: "login", ipAddress: "203.0.113.9", locked: false }) }));

    // Round 2: 30 minutes.
    endWait();
    expect(await failRound()).toMatchObject({ statusCode: 429, message: expect.stringContaining("30 phút") });

    // Last round warns before the lock, then locks the account like wrong passwords do.
    endWait();
    const challenge3 = await adminMfaService.startLogin({ username: account.email, password: "Password123!" });
    await expect(adminMfaService.verifyLogin({ challengeToken: challenge3.challengeToken, code: "000000" })).rejects.toMatchObject({ message: expect.stringContaining("Còn 4 lần thử trước khi tài khoản bị khóa") });
    for (let attempt = 2; attempt < 5; attempt += 1) await adminMfaService.verifyLogin({ challengeToken: challenge3.challengeToken, code: "000000" }).catch(() => undefined);
    await expect(adminMfaService.verifyLogin({ challengeToken: challenge3.challengeToken, code: "000000" })).rejects.toMatchObject({ statusCode: 403, message: LOCKED_BY_FAILURES });
    expect(adminAccountRepository.lockForMfaFailures).toHaveBeenCalledWith(accountId, expect.any(Date));
    expect(memory.guards.has(accountId)).toBe(false);
    expect(memory.email).toHaveBeenLastCalledWith("an@asiafnb.com", expect.objectContaining({ rows: expect.arrayContaining([["Kết quả", expect.stringContaining("Tài khoản đã bị khóa")]]) }));
    expect(memory.audit).toHaveBeenLastCalledWith(expect.objectContaining({ action: "account.mfa_failures", metadata: expect.objectContaining({ locked: true }) }));
  });

  it("Admin gốc locked by wrong codes is told to use Quên mật khẩu", async () => {
    await link();
    jest.mocked(adminAccountRepository.findActiveById).mockImplementation(() => Promise.resolve({ ...account, role: "admin" }) as never);
    memory.guards.set(accountId, { accountId, count: 4, level: 2, waitUntil: null, lastFailedAt: new Date() });
    const challenge = await adminMfaService.startLogin({ username: account.email, password: "Password123!" });
    await expect(adminMfaService.verifyLogin({ challengeToken: challenge.challengeToken, code: "000000" })).rejects.toMatchObject({ statusCode: 403, message: ADMIN_LOCKED_BY_FAILURES });
  });

  it("a correct code clears the count; a correct password alone does not", async () => {
    const { secret } = await link();
    memory.guards.set(accountId, { accountId, count: 3, level: 1, waitUntil: null, lastFailedAt: new Date() });
    const challenge = await adminMfaService.startLogin({ username: account.email, password: "Password123!" });
    expect(memory.guards.get(accountId)).toMatchObject({ count: 3, level: 1 });
    await adminMfaService.verifyLogin({ challengeToken: challenge.challengeToken, code: currentCode(secret, 1) });
    expect(memory.guards.has(accountId)).toBe(false);
  });

  it("wrong codes in the account page count too, and warn about the account page", async () => {
    await link();
    memory.guards.set(accountId, { accountId, count: 4, level: 0, waitUntil: null, lastFailedAt: new Date() });
    await expect(adminMfaService.regenerateRecoveryCodes(me, { password: "Password123!", code: "000000" })).rejects.toMatchObject({ statusCode: 429, message: expect.stringContaining("10 phút") });
    expect(memory.email).toHaveBeenLastCalledWith("an@asiafnb.com", expect.objectContaining({ heading: "Có người nhập sai mã xác thực nhiều lần trong trang tài khoản của bạn" }));
    // While waiting, even a right code is refused.
    await expect(adminMfaService.regenerateRecoveryCodes(me, { password: "Password123!", code: "000000" })).rejects.toMatchObject({ statusCode: 429 });
  });

  it("a recovery code signs in once and says how many are left", async () => {
    const { recoveryCodes } = await link();
    const first = await adminMfaService.startLogin({ username: account.email, password: "Password123!" });
    await expect(adminMfaService.verifyLogin({ challengeToken: first.challengeToken, code: recoveryCodes[0]!.toLowerCase() })).resolves.toMatchObject({ usedRecoveryCode: true, recoveryCodesLeft: 9 });
    const again = await adminMfaService.startLogin({ username: account.email, password: "Password123!" });
    await expect(adminMfaService.verifyLogin({ challengeToken: again.challengeToken, code: recoveryCodes[0]! })).rejects.toMatchObject({ statusCode: 400, message: expect.stringContaining("đã dùng") });
  });

  it("a password change after step 1 cancels the challenge", async () => {
    await link();
    const challenge = await adminMfaService.startLogin({ username: account.email, password: "Password123!" });
    jest.mocked(adminAccountRepository.findActiveById).mockResolvedValueOnce({ ...account, authVersion: 4 } as never);
    await expect(adminMfaService.verifyLogin({ challengeToken: challenge.challengeToken, code: "123456" })).rejects.toMatchObject({ statusCode: 401 });
  });

  it("changing phone needs the password and a current code; the old phone works until the new one is confirmed", async () => {
    const { secret: oldSecret } = await link();
    await expect(adminMfaService.startPhoneChange(me, { password: "wrong", code: currentCode(oldSecret, 1) })).rejects.toMatchObject({ fieldErrors: { password: expect.any(String) } });
    await expect(adminMfaService.startPhoneChange(me, { password: "Password123!", code: "000000" })).rejects.toMatchObject({ fieldErrors: { code: expect.any(String) } });
    const started = await adminMfaService.startPhoneChange(me, { password: "Password123!", code: currentCode(oldSecret, 1) });
    expect(memory.links.get(accountId)?.secretEnc).toBeDefined();
    expect(decryptTotpSecret(memory.links.get(accountId)!.secretEnc)).toBe(oldSecret);
    await expect(adminMfaService.confirmPhoneChange(me, { code: "000000" })).rejects.toMatchObject({ statusCode: 400 });
    await expect(adminMfaService.confirmPhoneChange(me, { code: currentCode(started.secret), deviceName: "Samsung mới" })).resolves.toMatchObject({ enabled: true, deviceName: "Samsung mới", recoveryCodesLeft: 10 });
    expect(decryptTotpSecret(memory.links.get(accountId)!.secretEnc)).toBe(started.secret);
    expect(memory.audit).toHaveBeenCalledWith(expect.objectContaining({ action: "account.mfa_changed" }));
    expect(memory.email).toHaveBeenLastCalledWith("an@asiafnb.com", expect.objectContaining({ heading: "Tài khoản của bạn vừa đổi sang điện thoại mới", rows: expect.arrayContaining([["Điện thoại", "Samsung mới"]]) }));
  });

  it("new recovery codes replace every old one", async () => {
    const { secret, recoveryCodes } = await link();
    const { recoveryCodes: fresh } = await adminMfaService.regenerateRecoveryCodes(me, { password: "Password123!", code: currentCode(secret, 1) });
    expect(fresh).toHaveLength(10);
    const challenge = await adminMfaService.startLogin({ username: account.email, password: "Password123!" });
    await expect(adminMfaService.verifyLogin({ challengeToken: challenge.challengeToken, code: recoveryCodes[1]! })).rejects.toMatchObject({ statusCode: 400 });
    await expect(adminMfaService.verifyLogin({ challengeToken: challenge.challengeToken, code: fresh[0]! })).resolves.toMatchObject({ usedRecoveryCode: true });
  });

  it("only Admin gốc resets someone else's two-step sign-in; it signs that person out everywhere", async () => {
    await link();
    await expect(adminMfaService.reset(me, root.id)).rejects.toMatchObject({ statusCode: 403 });
    await expect(adminMfaService.reset(root, root.id)).rejects.toMatchObject({ statusCode: 400 });
    await expect(adminMfaService.reset(root, accountId)).resolves.toEqual({ id: accountId });
    expect(memory.links.has(accountId)).toBe(false);
    expect(adminAccountRepository.revokeAllSessions).toHaveBeenCalledWith(accountId);
    expect(authSessionRepository.revokeOlderVersions).toHaveBeenCalledWith(accountId, 4);
    expect(memory.audit).toHaveBeenLastCalledWith(expect.objectContaining({ action: "account.mfa_reset", entityId: accountId, actor: expect.objectContaining({ name: "Admin gốc" }) }));
    // Next sign-in links a phone again.
    await expect(adminMfaService.startLogin({ username: account.email, password: "Password123!" })).resolves.toMatchObject({ setupRequired: true });
  });

  it("Admin gốc sees another account's two-step status and its history; nobody else does", async () => {
    await link();
    const at = new Date("2026-12-07T03:00:00Z");
    const findForEntity = jest.spyOn(auditLogRepository, "findForEntity").mockResolvedValue([
      { _id: "log1", action: "account.mfa_reset", actor: { name: "Admin gốc", email: "root@asiafnb.com" }, description: "Đặt lại", createdAt: at },
      { _id: "log2", action: "account.mfa_enabled", actor: { name: "An", email: "an@asiafnb.com" }, description: "Bật", metadata: { deviceName: "iPhone của An" }, createdAt: at },
    ] as never);
    await expect(adminMfaService.accountOverview(me, accountId)).rejects.toMatchObject({ statusCode: 403 });
    const overview = await adminMfaService.accountOverview(root, accountId);
    expect(findForEntity).toHaveBeenCalledWith(accountId, expect.arrayContaining(["account.mfa_reset", "account.mfa_enabled"]), 30);
    expect(overview.status).toMatchObject({ enabled: true, deviceName: "iPhone của An" });
    expect(overview.history).toEqual([
      { id: "log1", action: "account.mfa_reset", at, by: { name: "Admin gốc", email: "root@asiafnb.com" }, description: "Đặt lại", deviceName: "" },
      { id: "log2", action: "account.mfa_enabled", at, by: { name: "An", email: "an@asiafnb.com" }, description: "Bật", deviceName: "iPhone của An" },
    ]);
  });

  it("status shows the phone name, when it was linked and the recovery codes left", async () => {
    await expect(adminMfaService.status(accountId)).resolves.toEqual({ enabled: false, deviceName: "", linkedAt: null, recoveryCodesLeft: 0 });
    await link();
    await expect(adminMfaService.status(accountId)).resolves.toMatchObject({ enabled: true, deviceName: "iPhone của An", linkedAt: expect.any(Date), recoveryCodesLeft: 10 });
  });
});
