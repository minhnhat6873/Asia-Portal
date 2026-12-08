import PasswordResetGuardModel from "../../models/password-reset-guard.model";
import type { PasswordResetGuard, ResetPortal } from "../../interfaces/password-reset-guard.interface";

export const passwordResetGuardRepository = {
  find(key: string) {
    return PasswordResetGuardModel.findOne({ key }).lean() as Promise<PasswordResetGuard | null>;
  },
  /**
   * First code of a new window, only if there is no window or it ended before `endedBy`.
   * Null when a parallel request started one first.
   */
  async startWindow(key: string, portal: ResetPortal, now: Date, endedBy: Date, expiresAt: Date) {
    await PasswordResetGuardModel.init();
    try {
      return await PasswordResetGuardModel.findOneAndUpdate(
        { key, windowStartedAt: { $lte: endedBy } },
        { $set: { windowStartedAt: now, sent: 1, expiresAt, admin: null, user: null, ...{ [portal]: { issuedAt: now, wrong: 0 } } } },
        { upsert: true, returnDocument: "after" },
      ).lean() as PasswordResetGuard | null;
    } catch (error) {
      if ((error as { code?: number }).code === 11000) return null;
      throw error;
    }
  },
  /**
   * One more code in the same window: under the limit, and after the wait unless the last code
   * was used up by wrong entries. Null when not allowed (or a parallel request took it).
   */
  addCode(key: string, portal: ResetPortal, now: Date, rule: { windowStartedAt: Date; waitedSince: Date; maxSent: number; maxWrong: number }) {
    return PasswordResetGuardModel.findOneAndUpdate(
      { key, windowStartedAt: rule.windowStartedAt, sent: { $lt: rule.maxSent },
        $or: [{ [portal]: null }, { [`${portal}.issuedAt`]: { $lte: rule.waitedSince } }, { [`${portal}.wrong`]: { $gte: rule.maxWrong } }] },
      { $inc: { sent: 1 }, $set: { [portal]: { issuedAt: now, wrong: 0 } } },
      { returnDocument: "after" },
    ).lean() as Promise<PasswordResetGuard | null>;
  },
  /** Counts a wrong entry for that code only; null once it is used up or replaced. */
  addWrong(key: string, portal: ResetPortal, issuedAt: Date, maxWrong: number) {
    return PasswordResetGuardModel.findOneAndUpdate(
      { key, [`${portal}.issuedAt`]: issuedAt, [`${portal}.wrong`]: { $lt: maxWrong } },
      { $inc: { [`${portal}.wrong`]: 1 } },
      { returnDocument: "after" },
    ).lean() as Promise<PasswordResetGuard | null>;
  },
  remove(key: string) {
    return PasswordResetGuardModel.deleteOne({ key });
  },
};
