import bcrypt from "bcryptjs";
import { createHmac, randomUUID } from "crypto";
import type { ClientSession } from "mongoose";
import type { PasswordResetOtp, PasswordResetOtpSnapshot } from "../src/interfaces/password-reset-otp.interface";
import { passwordResetOtpService as service } from "../src/services/user/password-reset-otp.service";
import { passwordResetOtpRepository as repository } from "../src/repositories/admin/password-reset-otp.repository";
import { adminAccountRepository } from "../src/repositories/admin/account.repository";
import { emailService } from "../src/services/notification/email.service";
import type { Request, Response } from "express";
import { requestPasswordResetOtp, resendPasswordResetOtp } from "../src/controllers/admin/auth.controller";
import { useMemoryResetGuard } from "./helpers/password-reset-guard-memory";

const email = "owner@asiafnb.com", accountId = "507f1f77bcf86cd799439012", secret = "password-reset-test-only-secret";
const code = "123456", password = "NewPassword123!";
const digest = (value: string, requestId?: string) => createHmac("sha256", secret)
  .update(requestId ? `password-reset:${email}:${requestId}:${value}` : `password-reset:${email}:${value}`).digest("hex");
let pending: PasswordResetOtp | null;
let account: { _id: string; email: string; password: string; authVersion: number };
let previousSecret: string | undefined;
let transactionTail: Promise<void>;
let memory: ReturnType<typeof useMemoryResetGuard>;
const guardKey = createHmac("sha256", secret).update("password-reset-guard:" + email).digest("hex");
const session = {} as ClientSession;
function fixture(overrides: Partial<PasswordResetOtp> = {}): PasswordResetOtp {
  const requestId = randomUUID();
  return { email, requestId, otpHash: digest(code, requestId), otpAttempts: 0, resendCount: 0,
    otpExpiresAt: new Date(Date.now() + 180_000), resendAvailableAt: new Date(Date.now() - 1_000), ...overrides };
}
const same = (snapshot: PasswordResetOtpSnapshot) => Boolean(pending && pending.email === snapshot.email && pending.requestId === snapshot.requestId && pending.otpHash === snapshot.otpHash);
const usable = (snapshot: PasswordResetOtpSnapshot, now: Date) => same(snapshot) && pending!.otpExpiresAt > now && pending!.otpAttempts < 5;

beforeEach(() => {
  previousSecret = process.env.OTP_SECRET; process.env.OTP_SECRET = secret;
  pending = fixture(); account = { _id: accountId, email, password: "old-hash", authVersion: 0 }; transactionTail = Promise.resolve();
  jest.spyOn(console, "error").mockImplementation(() => undefined);
  jest.spyOn(bcrypt, "hash").mockImplementation((value) => Promise.resolve(`fixture-hash:${String(value)}`) as never);
  jest.spyOn(repository, "findByEmail").mockImplementation(() => Promise.resolve(pending ? { ...pending } : null) as never);
  jest.spyOn(repository, "incrementAttempts").mockImplementation((snapshot, now) => {
    if (!usable(snapshot, now)) return Promise.resolve(null) as never;
    pending!.otpAttempts++; return Promise.resolve({ ...pending }) as never;
  });
  jest.spyOn(repository, "consume").mockImplementation((snapshot, now, tx) => {
    expect(tx).toBe(session);
    if (!usable(snapshot, now)) return Promise.resolve(null) as never;
    const consumed = { ...pending }; pending = null; return Promise.resolve(consumed) as never;
  });
  jest.spyOn(repository, "transaction").mockImplementation(async (work) => {
    // Simulate serialized commits and rollback, like conflicting MongoDB writes.
    let unlock!: () => void;
    const before = transactionTail; transactionTail = new Promise<void>((resolve) => { unlock = resolve; });
    await before;
    const originalOtp = pending ? { ...pending } : null, originalAccount = { ...account };
    try { return await work(session); }
    catch (error) { pending = originalOtp; account = originalAccount; throw error; }
    finally { unlock(); }
  });
  jest.spyOn(repository, "deleteRequest").mockImplementation((snapshot) => {
    const matches = same(snapshot); if (matches) pending = null;
    return Promise.resolve({ deletedCount: Number(matches) }) as never;
  });
  jest.spyOn(repository, "reserve").mockImplementation((data) => {
    pending = { ...data }; return Promise.resolve({ ...pending }) as never;
  });
  jest.spyOn(adminAccountRepository, "findByEmail").mockImplementation(() => Promise.resolve({ ...account }) as never);
  jest.spyOn(adminAccountRepository, "unlockLoginFailed").mockResolvedValue({} as never);
  jest.spyOn(adminAccountRepository, "resetPassword").mockImplementation((_id, hash, tx, expectedEmail) => {
    expect(tx).toBe(session); expect(expectedEmail).toBe(email);
    account.password = hash; account.authVersion++; return Promise.resolve({ ...account }) as never;
  });
  jest.spyOn(emailService, "sendPasswordResetOtp").mockResolvedValue();
  memory = useMemoryResetGuard();
  // The fixture code was "sent": the email's guard has it open.
  memory.guards.set(guardKey, { key: guardKey, windowStartedAt: new Date(), sent: 1, admin: { issuedAt: new Date(), wrong: 0 }, user: null, expiresAt: new Date(Date.now() + 7_400_000) });
});
afterEach(() => {
  jest.restoreAllMocks();
  if (previousSecret === undefined) delete process.env.OTP_SECRET; else process.env.OTP_SECRET = previousSecret;
});

/** The email starts over: no code asked for yet. */
const freshGuard = () => memory.guards.clear();

it("20 simultaneous wrong guesses count exactly five, cancel the code, and a new one can be asked for at once", async () => {
  const results = await Promise.allSettled(Array.from({ length: 20 }, () => service.verify({ email, code: "999999" })));
  expect(results.every((r) => r.status === "rejected")).toBe(true);
  expect(pending!.otpAttempts).toBe(5);
  expect(memory.only("admin")!.wrong).toBe(5);
  await expect(service.verify({ email, code })).rejects.toMatchObject({ statusCode: 410, message: expect.stringContaining("đã bị hủy") });
  await expect(service.reset({ email, code, password })).rejects.toMatchObject({ statusCode: 410 });
  await expect(service.resend(email)).resolves.toEqual({ email, expiresInSeconds: 180, resendAfterSeconds: 60 });
  expect(emailService.sendPasswordResetOtp).toHaveBeenCalledTimes(1);
  expect(pending!.otpAttempts).toBe(0);
  expect(adminAccountRepository.resetPassword).not.toHaveBeenCalled();
});
it("a single OTP permits only one of 20 concurrent password resets", async () => {
  const results = await Promise.allSettled(Array.from({ length: 20 }, () => service.reset({ email, code, password })));
  expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  expect(adminAccountRepository.resetPassword).toHaveBeenCalledTimes(1);
  expect(account.authVersion).toBe(1); expect(pending).toBeNull();
  await expect(service.reset({ email, code, password })).rejects.toThrow();
});
it("verify alone does not consume an OTP, but resetting consumes it and starts the email's count over", async () => {
  await service.verify({ email, code }); expect(pending).not.toBeNull(); expect(repository.consume).not.toHaveBeenCalled();
  await service.reset({ email, code, password }); expect(pending).toBeNull();
  expect(memory.guards.size).toBe(0);
});
it.each(["expired", "locked", "replaced"])("rechecks an OTP that becomes %s while the new password is being hashed", async (mode) => {
  jest.mocked(bcrypt.hash).mockImplementation(async () => {
    if (mode === "expired") pending!.otpExpiresAt = new Date(0);
    if (mode === "locked") pending!.otpAttempts = 5;
    if (mode === "replaced") pending = fixture();
    return "fixture-hash" as never;
  });
  await expect(service.reset({ email, code, password })).rejects.toMatchObject({ statusCode: 400 });
  expect(adminAccountRepository.resetPassword).not.toHaveBeenCalled(); expect(account.authVersion).toBe(0);
});
it.each(["missing-account", "write-failure", "changed-account"])("rolls back OTP consumption on %s", async (mode) => {
  if (mode === "missing-account") jest.mocked(adminAccountRepository.findByEmail).mockResolvedValue(null);
  if (mode === "write-failure") jest.mocked(adminAccountRepository.resetPassword).mockRejectedValue(new Error("database write failed"));
  if (mode === "changed-account") jest.mocked(adminAccountRepository.resetPassword).mockResolvedValue(null);
  await expect(service.reset({ email, code, password })).rejects.toThrow();
  expect(pending).not.toBeNull(); expect(account.authVersion).toBe(0); expect(account.password).toBe("old-hash");
});
it("a stale wrong-guess response cannot increment the new generation", async () => {
  const original = pending!;
  jest.mocked(repository.findByEmail).mockImplementationOnce(() => {
    pending = fixture(); return Promise.resolve({ ...original }) as never;
  });
  await expect(service.verify({ email, code: "999999" })).rejects.toMatchObject({ statusCode: 400 });
  expect(pending!.requestId).not.toBe(original.requestId); expect(pending!.otpAttempts).toBe(0);
});
it("a new code replaces the old one: the old code stops working and the new one has 5 entries again", async () => {
  for (let i = 0; i < 3; i++) await expect(service.verify({ email, code: "999999" })).rejects.toMatchObject({ statusCode: 400 });
  const original = { ...pending! };
  memory.age(61_000);
  await service.resend(email);
  expect(pending!.otpAttempts).toBe(0); expect(pending!.requestId).not.toBe(original.requestId);
  const sentCode = jest.mocked(emailService.sendPasswordResetOtp).mock.calls[0]![1];
  expect(pending!.otpHash).toBe(digest(sentCode, pending!.requestId));
  if (sentCode !== code) {
    await expect(service.verify({ email, code })).rejects.toMatchObject({ message: "Mã xác thực không đúng. Bạn còn 4 lần thử." });
  }
  await service.verify({ email, code: sentCode });
});
it("within 60 seconds \"Gửi lại mã\" and \"Quên mật khẩu\" send nothing and keep the current code", async () => {
  const before = { ...pending! };
  const resent = await service.resend(email);
  expect(resent.resendAfterSeconds).toBeGreaterThan(55);
  await service.start({ email });
  expect(emailService.sendPasswordResetOtp).not.toHaveBeenCalled();
  expect(pending).toEqual(before);
});
it("10 simultaneous requests send only one code", async () => {
  freshGuard();
  const results = await Promise.allSettled(Array.from({ length: 10 }, () => service.resend(email)));
  expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(10);
  expect(emailService.sendPasswordResetOtp).toHaveBeenCalledTimes(1);
});
it("start stores a generation-bound hash and returns no OTP/hash/internal ID", async () => {
  pending = null; freshGuard();
  const result = await service.start({ email });
  const sentCode = jest.mocked(emailService.sendPasswordResetOtp).mock.calls[0]![1];
  expect(pending!.otpHash).toBe(digest(sentCode, pending!.requestId));
  expect(result).toEqual({ email, expiresInSeconds: 180, resendAfterSeconds: 60 });
});
it("initial SMTP failure cannot delete a newer request", async () => {
  pending = null; freshGuard(); let newerId: string | undefined;
  jest.mocked(emailService.sendPasswordResetOtp).mockImplementation(async () => {
    pending = fixture(); newerId = pending.requestId; throw new Error("SMTP failed");
  });
  await expect(service.start({ email })).resolves.toMatchObject({ email, expiresInSeconds: 180 }); expect(pending!.requestId).toBe(newerId);
});
it("an SMTP failure removes only the code that failed", async () => {
  pending = null; freshGuard();
  jest.mocked(emailService.sendPasswordResetOtp).mockRejectedValue(new Error("SMTP failed"));
  await service.start({ email });
  await new Promise((resolve) => setImmediate(resolve));
  expect(pending).toBeNull();
  expect(console.error).toHaveBeenCalledWith("PASSWORD_RESET_DELIVERY_FAILED");
});
it("supports an existing OTP issued before generation IDs were added", async () => {
  delete pending!.requestId; pending!.otpHash = digest(code);
  await service.reset({ email, code, password }); expect(pending).toBeNull();
});
it("fails closed if the transaction cannot start", async () => {
  jest.mocked(repository.transaction).mockRejectedValue(new Error("transaction unavailable"));
  await expect(service.reset({ email, code, password })).rejects.toThrow("transaction unavailable");
  expect(pending).not.toBeNull(); expect(adminAccountRepository.resetPassword).not.toHaveBeenCalled();
});
it("admin portal: a new password asks to lift a wrong-password lock (the repository allows it for Admin gốc only)", async () => {
  await service.reset({ email, code, password });
  expect(adminAccountRepository.unlockLoginFailed).toHaveBeenCalledTimes(1);
});

it("the HTTP start and resend responses are identical for existing, unknown and waiting emails", async () => {
  for (const handler of [requestPasswordResetOtp, resendPasswordResetOtp]) {
    const replies: unknown[] = [];
    for (const state of ["existing", "unknown", "waiting"]) {
      pending = state === "unknown" ? null : fixture();
      if (state !== "waiting") freshGuard();
      else memory.guards.set(guardKey, { key: guardKey, windowStartedAt: new Date(), sent: 1, admin: { issuedAt: new Date(), wrong: 0 }, user: null, expiresAt: new Date(Date.now() + 7_400_000) });
      jest.mocked(adminAccountRepository.findByEmail).mockResolvedValue(state === "unknown" ? null : { ...account } as never);
      const response = { status: jest.fn().mockReturnThis(), json: jest.fn() };
      const next = jest.fn();
      await handler({ body: { email } } as Request, response as unknown as Response, next);
      expect(next).not.toHaveBeenCalled();
      expect(response.status).toHaveBeenCalledWith(200);
      replies.push(response.json.mock.calls[0]![0]);
    }
    expect(replies[0]).toEqual(replies[1]);
    expect(replies[1]).toEqual(replies[2]);
    expect(replies[0]).toMatchObject({ success: true, message: expect.stringContaining("Nếu email") });
  }
});

it("a slow SMTP operation does not hold the response open", async () => {
  pending = null; freshGuard();
  let finish!: () => void;
  jest.mocked(emailService.sendPasswordResetOtp).mockImplementation(() => new Promise<void>(resolve => { finish = resolve; }));
  try {
    await expect(service.start({ email })).resolves.toMatchObject({ email, expiresInSeconds: 180 });
    expect(finish).toBeDefined();
  } finally { finish?.(); }
});

it("wrong codes get the same answers whether or not the email has an account", async () => {
  const answers: unknown[][] = [];
  for (const state of ["existing", "unknown"]) {
    freshGuard();
    pending = null;
    jest.mocked(adminAccountRepository.findByEmail).mockResolvedValue(state === "unknown" ? null : { ...account } as never);
    await service.start({ email });
    const run: unknown[] = [];
    for (let i = 0; i < 6; i++) run.push(await service.verify({ email, code: "000000" }).catch((error) => ({ status: error.statusCode, message: error.message })));
    answers.push(run);
  }
  expect(answers[0]).toEqual(answers[1]);
  expect(answers[0]![0]).toEqual({ status: 400, message: "Mã xác thực không đúng. Bạn còn 4 lần thử." });
  expect(answers[0]![5]).toMatchObject({ status: 410 });
});

it("the 6th code in 2 hours is refused the same way with or without an account, and nothing is sent", async () => {
  const refusals: unknown[] = [];
  for (const state of ["existing", "unknown"]) {
    memory.guards.set(guardKey, { key: guardKey, windowStartedAt: new Date(Date.now() - 600_000), sent: 5, admin: { issuedAt: new Date(Date.now() - 120_000), wrong: 0 }, user: null, expiresAt: new Date(Date.now() + 7_000_000) });
    jest.mocked(adminAccountRepository.findByEmail).mockResolvedValue(state === "unknown" ? null : { ...account } as never);
    refusals.push(await service.start({ email }).catch((error) => ({ status: error.statusCode, message: error.message })));
  }
  expect(refusals[0]).toEqual(refusals[1]);
  expect(refusals[0]).toMatchObject({ status: 429, message: expect.stringContaining("1 giờ 50 phút") });
  expect(emailService.sendPasswordResetOtp).not.toHaveBeenCalled();
});

it("database outages are still errors rather than fake success", async () => {
  freshGuard();
  jest.mocked(adminAccountRepository.findByEmail).mockRejectedValue(new Error("database unavailable"));
  await expect(service.start({ email })).rejects.toThrow("database unavailable");
  expect(emailService.sendPasswordResetOtp).not.toHaveBeenCalled();
});
