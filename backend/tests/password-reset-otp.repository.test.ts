import type { ClientSession } from "mongoose";
import mongoose from "mongoose";
import { passwordResetOtpRepository as repository } from "../src/repositories/admin/password-reset-otp.repository";
import { adminAccountRepository } from "../src/repositories/admin/account.repository";
import PasswordResetOtpModel from "../src/models/password-reset-otp.model";
import AccountModel from "../src/models/account.model";
import PasswordResetGuardModel from "../src/models/password-reset-guard.model";
import { passwordResetGuardRepository as guards } from "../src/repositories/admin/password-reset-guard.repository";

const snapshot = { email: "review@asiafnb.com", requestId: "ebed2e4a-b4e8-4b87-9355-5205d3ec6b04", otpHash: "old-otp-hash" };
const now = new Date(), session = {} as ClientSession;
function chain(result: unknown = null) {
  return { select: jest.fn().mockReturnThis(), lean: jest.fn().mockResolvedValue(result) };
}
afterEach(() => jest.restoreAllMocks());

it("a new reset code replaces the earlier one of the email (the guard decided it may be sent)", async () => {
  jest.spyOn(PasswordResetOtpModel, "init").mockResolvedValue(PasswordResetOtpModel);
  const query = jest.spyOn(PasswordResetOtpModel, "findOneAndUpdate").mockReturnValue(chain() as never);
  const data = { ...snapshot, otpExpiresAt: now, resendAvailableAt: now, otpAttempts: 0, resendCount: 0 };
  await repository.reserve(data);
  expect(query.mock.calls[0]![0]).toEqual({ email: snapshot.email });
  expect(query.mock.calls[0]![1]).toEqual({ $set: data });
});

it("atomically increments attempts with generation, expiry and maximum guards", async () => {
  const query = jest.spyOn(PasswordResetOtpModel, "findOneAndUpdate").mockReturnValue(chain() as never);
  await repository.incrementAttempts(snapshot, now);
  expect(query).toHaveBeenCalledWith({ ...snapshot, otpExpiresAt: { $gt: now }, otpAttempts: { $lt: 5 } },
    { $inc: { otpAttempts: 1 } }, { returnDocument: "after" });
});
it("consumes exactly the expected generation within the supplied MongoDB transaction", async () => {
  const query = jest.spyOn(PasswordResetOtpModel, "findOneAndDelete").mockReturnValue(chain() as never);
  await repository.consume(snapshot, now, session);
  expect(query).toHaveBeenCalledWith({ ...snapshot, otpExpiresAt: { $gt: now }, otpAttempts: { $lt: 5 } }, { session });
});
it("legacy OTPs can only match records that still have no generation ID", async () => {
  const query = jest.spyOn(PasswordResetOtpModel, "findOneAndDelete").mockReturnValue(chain() as never);
  await repository.consume({ email: snapshot.email, otpHash: snapshot.otpHash }, now, session);
  expect(query.mock.calls[0]![0]).toMatchObject({ requestId: { $exists: false } });
});
it("password update and session-version revocation participate in the OTP transaction", async () => {
  const query = jest.spyOn(AccountModel, "findOneAndUpdate").mockReturnValue(chain() as never);
  await adminAccountRepository.resetPassword("507f1f77bcf86cd799439012", "new-password-hash", session, snapshot.email);
  expect(query).toHaveBeenCalledWith({ _id: "507f1f77bcf86cd799439012", email: snapshot.email },
    { $set: { password: "new-password-hash", loginGuard: null }, $inc: { authVersion: 1 } }, { returnDocument: "after", runValidators: true, session });
});
it("delegates commit/rollback and write-conflict retry to MongoDB transactions", async () => {
  const transaction = jest.spyOn(mongoose.connection, "transaction").mockResolvedValue("committed" as never);
  const work = jest.fn().mockResolvedValue("result");
  await expect(repository.transaction(work)).resolves.toBe("committed");
  expect(transaction).toHaveBeenCalledWith(work, { readPreference: "primary" });
});
it("\"Quên mật khẩu\" unlocks only an Admin gốc locked by wrong passwords, never a manual or HR lock", async () => {
  const update = jest.spyOn(AccountModel, "updateOne").mockResolvedValue({} as never);
  await adminAccountRepository.unlockLoginFailed("507f1f77bcf86cd799439012");
  expect(update).toHaveBeenCalledWith(
    { _id: "507f1f77bcf86cd799439012", role: "admin", status: "inactive", "lock.kind": "login-failed", isDeleted: { $ne: true } },
    { $set: { status: "active", lock: null, loginGuard: null } }, {});
});

it("reset guard: a new window starts only when none is running (a parallel one loses on the unique key)", async () => {
  jest.spyOn(PasswordResetGuardModel, "init").mockResolvedValue(PasswordResetGuardModel);
  const query = jest.spyOn(PasswordResetGuardModel, "findOneAndUpdate").mockReturnValue(chain() as never);
  const endedBy = new Date(now.getTime() - 7_200_000), expiresAt = new Date(now.getTime() + 7_380_000);
  await guards.startWindow("key", "user", now, endedBy, expiresAt);
  expect(query).toHaveBeenCalledWith({ key: "key", windowStartedAt: { $lte: endedBy } },
    { $set: { windowStartedAt: now, sent: 1, expiresAt, admin: null, user: { issuedAt: now, wrong: 0 } } },
    { upsert: true, returnDocument: "after" });
  query.mockReturnValue({ lean: jest.fn().mockRejectedValue(Object.assign(new Error("duplicate"), { code: 11000 })) } as never);
  await expect(guards.startWindow("key", "user", now, endedBy, expiresAt)).resolves.toBeNull();
});
it("reset guard: one more code only in the same window, under the limit, after the wait or a cancelled code", async () => {
  const query = jest.spyOn(PasswordResetGuardModel, "findOneAndUpdate").mockReturnValue(chain() as never);
  const rule = { windowStartedAt: new Date(0), waitedSince: new Date(1), maxSent: 5, maxWrong: 5 };
  await guards.addCode("key", "admin", now, rule);
  expect(query).toHaveBeenCalledWith(
    { key: "key", windowStartedAt: rule.windowStartedAt, sent: { $lt: 5 },
      $or: [{ admin: null }, { "admin.issuedAt": { $lte: rule.waitedSince } }, { "admin.wrong": { $gte: 5 } }] },
    { $inc: { sent: 1 }, $set: { admin: { issuedAt: now, wrong: 0 } } }, { returnDocument: "after" });
});
it("reset guard: a wrong entry counts only for the same code and never past the limit", async () => {
  const query = jest.spyOn(PasswordResetGuardModel, "findOneAndUpdate").mockReturnValue(chain() as never);
  await guards.addWrong("key", "user", now, 5);
  expect(query).toHaveBeenCalledWith({ key: "key", "user.issuedAt": now, "user.wrong": { $lt: 5 } },
    { $inc: { "user.wrong": 1 } }, { returnDocument: "after" });
});
