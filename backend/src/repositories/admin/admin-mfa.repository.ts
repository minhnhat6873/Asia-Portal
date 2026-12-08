import type { AdminMfa, AdminMfaChallenge, AdminMfaGuard } from "../../interfaces/admin-mfa.interface";
import { AdminMfaChallengeModel, AdminMfaGuardModel, AdminMfaModel } from "../../models/admin-mfa.model";

type StoredMfa = AdminMfa & { secretEnc: string; recoveryCodes: AdminMfa["recoveryCodes"]; pending: AdminMfa["pending"] };

export const adminMfaRepository = {
  findByAccount(accountId: string) {
    return AdminMfaModel.findOne({ accountId }).lean() as Promise<AdminMfa | null>;
  },
  /** With the encrypted secret, the recovery-code hashes and a pending phone change. */
  findByAccountWithSecrets(accountId: string) {
    return AdminMfaModel.findOne({ accountId }).select("+secretEnc +recoveryCodes +pending").lean() as Promise<StoredMfa | null>;
  },
  /** Which of these accounts have a linked phone (for the accounts list). */
  async linkedAccountIds(accountIds: string[]) {
    const rows = await AdminMfaModel.find({ accountId: { $in: accountIds } }).select("accountId").lean() as { accountId: string }[];
    return new Set(rows.map((row) => row.accountId));
  },
  /** First link, or a new phone: replaces any previous link. */
  link(accountId: string, data: { secretEnc: string; deviceName: string; lastUsedStep: number; recoveryCodes?: AdminMfa["recoveryCodes"] }) {
    return AdminMfaModel.findOneAndUpdate(
      { accountId },
      { $set: { secretEnc: data.secretEnc, deviceName: data.deviceName, linkedAt: new Date(), lastUsedStep: data.lastUsedStep, pending: null, ...(data.recoveryCodes ? { recoveryCodes: data.recoveryCodes } : {}) } },
      { upsert: true, returnDocument: "after" },
    ).lean();
  },
  /**
   * Accepts a code's step only if it is newer than the last one used. Two sign-ins racing
   * with the same code: only one wins.
   */
  claimStep(accountId: string, step: number) {
    return AdminMfaModel.findOneAndUpdate(
      { accountId, $or: [{ lastUsedStep: null }, { lastUsedStep: { $lt: step } }] },
      { $set: { lastUsedStep: step } },
      { returnDocument: "after" },
    ).lean();
  },
  /** Marks one recovery code used; null if it was already used (or never existed). */
  useRecoveryCode(accountId: string, hash: string) {
    return AdminMfaModel.findOneAndUpdate(
      { accountId, recoveryCodes: { $elemMatch: { hash, usedAt: null } } },
      { $set: { "recoveryCodes.$.usedAt": new Date() } },
      { returnDocument: "after" },
    ).select("+recoveryCodes").lean() as Promise<StoredMfa | null>;
  },
  replaceRecoveryCodes(accountId: string, recoveryCodes: AdminMfa["recoveryCodes"]) {
    return AdminMfaModel.findOneAndUpdate({ accountId }, { $set: { recoveryCodes } }, { returnDocument: "after" }).lean();
  },
  setPending(accountId: string, pending: NonNullable<AdminMfa["pending"]>) {
    return AdminMfaModel.findOneAndUpdate({ accountId }, { $set: { pending } }, { returnDocument: "after" }).lean();
  },
  remove(accountId: string) {
    return AdminMfaModel.deleteOne({ accountId });
  },
  removeAll() {
    return AdminMfaModel.deleteMany({});
  },

  // ---- wrong codes (same rounds as wrong passwords) ----
  findGuard(accountId: string) {
    return AdminMfaGuardModel.findOne({ accountId }).lean() as Promise<AdminMfaGuard | null>;
  },
  /** Counts one wrong code. A quiet day (resetAfterMs) starts the counter over first. */
  async addGuardFailure(accountId: string, at: Date, resetAfterMs: number) {
    await AdminMfaGuardModel.updateOne({ accountId, lastFailedAt: { $lt: new Date(at.getTime() - resetAfterMs) } }, { $set: { count: 0, level: 0, waitUntil: null } });
    return AdminMfaGuardModel.findOneAndUpdate({ accountId }, { $inc: { count: 1 }, $set: { lastFailedAt: at } }, { upsert: true, returnDocument: "after" }).lean() as Promise<AdminMfaGuard>;
  },
  /** Closes a full round (only one of several parallel requests wins): next level, and its wait. */
  closeGuardRound(accountId: string, level: number, fullCount: number, waitUntil: Date | null) {
    return AdminMfaGuardModel.findOneAndUpdate(
      { accountId, level, count: { $gte: fullCount } },
      { $set: { count: 0, level: level + 1, waitUntil } },
      { returnDocument: "after" },
    ).lean() as Promise<AdminMfaGuard | null>;
  },
  clearGuard(accountId: string) {
    return AdminMfaGuardModel.deleteOne({ accountId });
  },

  // ---- sign-in step 2 ----
  createChallenge(data: AdminMfaChallenge) {
    return AdminMfaChallengeModel.create(data);
  },
  findChallenge(tokenHash: string) {
    return AdminMfaChallengeModel.findOne({ tokenHash, expiresAt: { $gt: new Date() } }).select("+setupSecretEnc").lean() as Promise<(AdminMfaChallenge & { setupSecretEnc: string | null }) | null>;
  },
  /** Removes it; true only for the one request that did (a challenge is used once). */
  async consumeChallenge(tokenHash: string) {
    const result = await AdminMfaChallengeModel.deleteOne({ tokenHash });
    return result.deletedCount === 1;
  },
  removeChallengesOf(accountId: string) {
    return AdminMfaChallengeModel.deleteMany({ accountId });
  },
};
