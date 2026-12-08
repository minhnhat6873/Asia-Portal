import type {
  Account,
  AccountActorRef,
  AccountLock,
  AccountRole,
  CreateAdminAccountInput,
  RegisterAccountInput,
  UpdateAdminAccountInput,
} from "../../interfaces/account.interface";
import AccountModel from "../../models/account.model";
import { LOGIN_FAILS_PER_ROUND, LOGIN_GUARD_RESET_MS, LOGIN_WAIT_MINUTES } from "../../config/login-guard.config";
import type { ClientSession } from "mongoose";
import { accountPhonePattern, normalizeAccountPhone } from "../../utils/account/normalizeContact";

type LoginSnapshot = { password?: string; authVersion?: number };
function loginUpdateFilter(id: unknown, at: Date, snapshot?: LoginSnapshot) {
  return {
    _id: id, status: "active", isDeleted: { $ne: true },
    $or: [{ "loginGuard.waitUntil": null }, { "loginGuard.waitUntil": { $lte: at } }],
    ...(snapshot?.password === undefined ? {} : { password: snapshot.password }),
    ...(snapshot ? { $expr: { $eq: [{ $ifNull: ["$authVersion", 0] }, snapshot.authVersion ?? 0] } } : {}),
  };
}

export const adminAccountRepository = {
  findForSessions(id: string) {
    return AccountModel.findById(id).select("+authVersion").lean();
  },
  revokeAllSessions(id: string) {
    return AccountModel.findByIdAndUpdate(id, { $inc: { authVersion: 1 } }, { returnDocument: "after" })
      .select("+authVersion").lean();
  },
  removePermissionGroup(groupId: string) {
    return AccountModel.updateMany(
      { permissionGroupIds: groupId, role: { $ne: "admin" } },
      { $pull: { permissionGroupIds: groupId } },
    );
  },

  // Accounts in the trash cannot sign in; they answer like an unknown username.
  findByUsernameWithPassword(username: string) {
    return AccountModel.findOne({ username: username.trim().toLowerCase(), isDeleted: { $ne: true } }).select("+password +authVersion +loginGuard");
  },

  /** Any account (also in the trash): usernames stay unique. */
  findByUsername(username: string, session?: ClientSession) {
    return AccountModel.findOne({ username: username.trim().toLowerCase() }).session(session ?? null).lean();
  },

  /** Accounts made before usernames existed sign in with their email. Safe to run at every start. */
  fillMissingUsernames() {
    return AccountModel.updateMany(
      { $or: [{ username: { $exists: false } }, { username: null }, { username: "" }] },
      [{ $set: { username: { $toLower: { $trim: { input: "$email" } } } } }],
      // Mongoose 9 refuses an aggregation-pipeline update unless asked for explicitly.
      { timestamps: false, updatePipeline: true },
    );
  },

  // ---- wrong passwords (see services/admin/login-guard.service.ts) ----
  addLoginFailure(id: unknown, at: Date, snapshot?: LoginSnapshot) {
    const full = { $gte: ["$loginGuard.count", LOGIN_FAILS_PER_ROUND] };
    const lock = { $and: [full, { $gte: ["$loginGuard.level", LOGIN_WAIT_MINUTES.length] }] };
    return AccountModel.findOneAndUpdate(
      loginUpdateFilter(id, at, snapshot),
      // Reset, increment, close the round and start its wait/lock in ONE write.
      // The filter is rechecked by MongoDB when concurrent updates contend.
      [
        { $set: { loginGuard: { $mergeObjects: [
          { count: 0, level: 0, waitUntil: null },
          { $cond: [
            { $lt: [{ $ifNull: ["$loginGuard.lastFailedAt", at] }, new Date(at.getTime() - LOGIN_GUARD_RESET_MS)] },
            {}, { $ifNull: ["$loginGuard", {}] },
          ] },
        ] } } },
        { $set: { "loginGuard.count": { $add: ["$loginGuard.count", 1] }, "loginGuard.lastFailedAt": at } },
        { $set: {
          status: { $cond: [lock, "inactive", "$status"] },
          lock: { $cond: [lock, { kind: "login-failed", at }, "$lock"] },
          authVersion: { $cond: [lock, { $add: [{ $ifNull: ["$authVersion", 0] }, 1] }, "$authVersion"] },
          loginGuard: { $cond: [lock, null, { $cond: [full, {
            count: 0, level: { $add: ["$loginGuard.level", 1] }, lastFailedAt: at,
            waitUntil: { $add: [at, { $cond: [
              { $eq: ["$loginGuard.level", 0] }, LOGIN_WAIT_MINUTES[0] * 60_000, LOGIN_WAIT_MINUTES[1] * 60_000,
            ] }] },
          }, "$loginGuard"] }] },
        } },
      ],
      { returnDocument: "after", timestamps: false, updatePipeline: true },
    ).select("+loginGuard").lean();
  },
  /** Too many wrong authenticator codes: locked like wrong passwords (same unlock paths), with its own reason. */
  lockForMfaFailures(id: unknown, at: Date) {
    return AccountModel.findOneAndUpdate(
      { _id: id, status: "active", isDeleted: { $ne: true } },
      { $set: { status: "inactive", lock: { kind: "login-failed", note: "Nhập sai mã xác thực 2 bước quá nhiều lần", at }, loginGuard: null }, $inc: { authVersion: 1 } },
      { returnDocument: "after" },
    ).lean();
  },
  findLoginGuard(id: unknown) {
    return AccountModel.findById(id).select("+loginGuard").lean();
  },
  clearLoginGuard(id: unknown, at = new Date(), snapshot?: LoginSnapshot) {
    return AccountModel.findOneAndUpdate(loginUpdateFilter(id, at, snapshot), { $set: { loginGuard: null } },
      { returnDocument: "after", timestamps: false }).select("+loginGuard").lean();
  },
  /**
   * An Admin gốc who sets a new password through "Quên mật khẩu" lifts a lock caused by wrong
   * passwords (only that kind). Everyone else waits for an admin to unlock them.
   */
  unlockLoginFailed(id: unknown, session?: ClientSession) {
    return AccountModel.updateOne(
      { _id: id, role: "admin", status: "inactive", "lock.kind": "login-failed", isDeleted: { $ne: true } },
      { $set: { status: "active", lock: null, loginGuard: null } },
      { ...(session ? { session } : {}) },
    );
  },

  findByIdWithPassword(id: string) {
    return AccountModel.findById(id).select("+password");
  },

  changePasswordIfUnchanged(id: string, email: string, currentPasswordHash: string, newPasswordHash: string, session: ClientSession) {
    return AccountModel.findOneAndUpdate(
      { _id: id, email, password: currentPasswordHash, status: "active", role: { $in: ["admin", "manager"] } },
      { $set: { password: newPasswordHash }, $inc: { authVersion: 1 } }, { session, returnDocument: "after", runValidators: true },
    ).lean();
  },

  // Any role (user portal). Matching the old hash makes a concurrent change lose cleanly.
  setPasswordIfUnchanged(id: string, currentPasswordHash: string, newPasswordHash: string) {
    return AccountModel.findOneAndUpdate(
      { _id: id, password: currentPasswordHash, status: "active", isDeleted: { $ne: true } },
      { $set: { password: newPasswordHash }, $inc: { authVersion: 1 } }, { returnDocument: "after", runValidators: true },
    ).select("+authVersion").lean();
  },

  changeEmailIfUnchanged(id: string, currentEmail: string, newEmail: string, currentPasswordHash: string, session: ClientSession) {
    return AccountModel.findOneAndUpdate(
      { _id: id, email: currentEmail, password: currentPasswordHash, status: "active", role: { $in: ["admin", "manager"] } },
      { $set: { email: newEmail } }, { session, returnDocument: "after", runValidators: true },
    ).lean();
  },

  findActiveById(id: string, session?: ClientSession) {
    return AccountModel.findOne({ _id: id, status: "active", isDeleted: { $ne: true } }).select("+authVersion").session(session ?? null).lean();
  },

  findByEmail(email: string, session?: ClientSession) {
    const escaped = email.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return AccountModel.findOne({ email: new RegExp("^\\s*" + escaped + "\\s*$", "i") }).session(session ?? null).lean();
  },

  findByPhone(phone: string) {
    return AccountModel.findOne({ $or: [
      { phoneKey: normalizeAccountPhone(phone) },
      { phone: accountPhonePattern(phone) },
    ] }).lean();
  },

  findAll(roles?: AccountRole[]) {
    return AccountModel.find({ isDeleted: { $ne: true }, ...(roles ? { role: { $in: roles } } : {}) }).sort({ createdAt: -1 }).lean();
  },

  findDeleted(roles?: AccountRole[]) {
    return AccountModel.find({ isDeleted: true, ...(roles ? { role: { $in: roles } } : {}) }).sort({ deletedAt: -1 }).lean();
  },

  // Emails are stored lowercase; used to show which employees already have an account.
  /** Sets the account's own picture; returns the previous one so its file can be removed. */
  setAvatar(id: string, avatar: string, avatarPublicId: string) {
    return AccountModel.findOneAndUpdate(
      { _id: id, status: "active", isDeleted: { $ne: true } },
      { $set: { avatar, avatarPublicId } },
      { returnDocument: "before" },
    ).select("avatar +avatarPublicId").lean();
  },

  clearAvatar(id: string) {
    return AccountModel.findOneAndUpdate(
      { _id: id, isDeleted: { $ne: true } },
      { $set: { avatar: "" }, $unset: { avatarPublicId: "" } },
      { returnDocument: "before" },
    ).select("avatar +avatarPublicId").lean();
  },

  findByEmails(emails: string[]) {
    return AccountModel.find({ email: { $in: emails.map((email) => email.trim().toLowerCase()) } })
      .select("_id email role status isDeleted").lean();
  },

  // Employee left or was removed: lock the linked login and end its sessions.
  // Admin gốc accounts are never changed automatically.
  lockLinked(id: string, kind: "employee-left" | "employee-deleted") {
    return AccountModel.findOneAndUpdate(
      { _id: id, role: { $ne: "admin" }, status: { $ne: "inactive" }, isDeleted: { $ne: true } },
      { $set: { status: "inactive", lock: { kind, at: new Date() } }, $inc: { authVersion: 1 } },
      { returnDocument: "after" },
    ).lean();
  },

  // Employee permanently deleted: move the linked login to the account trash.
  trashLinked(id: string, by?: AccountActorRef) {
    return AccountModel.findOneAndUpdate(
      { _id: id, role: { $ne: "admin" }, isDeleted: { $ne: true } },
      { $set: { isDeleted: true, deletedAt: new Date(), ...(by ? { deletedBy: by } : {}), status: "inactive", lock: { kind: "employee-deleted", at: new Date() } }, $inc: { authVersion: 1 } },
      { returnDocument: "after" },
    ).lean();
  },

  countAll() {
    return AccountModel.countDocuments({ isDeleted: { $ne: true } });
  },

  countByStatus(status: "pending" | "active" | "inactive") {
    return AccountModel.countDocuments({ status, isDeleted: { $ne: true } });
  },

  // Lock by hand: sign-in stops and every session ends (authVersion).
  lock(id: string, lock: AccountLock, expectedRole: AccountRole, session: ClientSession) {
    return AccountModel.findOneAndUpdate(
      { _id: id, role: expectedRole, status: { $ne: "inactive" }, isDeleted: { $ne: true } },
      { $set: { status: "inactive", lock }, $inc: { authVersion: 1 } },
      { returnDocument: "after", runValidators: true, session },
    ).lean();
  },

  unlock(id: string, expectedRole: AccountRole, session: ClientSession) {
    return AccountModel.findOneAndUpdate(
      { _id: id, role: expectedRole, status: "inactive", isDeleted: { $ne: true } },
      { $set: { status: "active", lock: null, loginGuard: null } },
      { returnDocument: "after", session },
    ).lean();
  },

  // Soft delete: the account moves to the trash, stops signing in and keeps its email.
  softDelete(id: string, by: AccountActorRef, expectedRole: AccountRole, session: ClientSession) {
    return AccountModel.findOneAndUpdate(
      { _id: id, role: expectedRole, isDeleted: { $ne: true } },
      { $set: { isDeleted: true, deletedAt: new Date(), deletedBy: by, status: "inactive" }, $inc: { authVersion: 1 } },
      { returnDocument: "after", session },
    ).lean();
  },

  // Restored accounts stay locked until someone unlocks them.
  restore(id: string, lock: AccountLock, expectedRole: AccountRole, session: ClientSession) {
    return AccountModel.findOneAndUpdate(
      { _id: id, role: expectedRole, isDeleted: true },
      { $set: { isDeleted: false, status: "inactive", lock }, $unset: { deletedAt: 1, deletedBy: 1 } },
      { returnDocument: "after", session },
    ).lean();
  },

  permanentlyDelete(id: string, expectedRole: AccountRole, session: ClientSession) {
    return AccountModel.findOneAndDelete({ _id: id, role: expectedRole, isDeleted: true }, { session }).select("+avatarPublicId").lean();
  },

  findById(id: string, session?: ClientSession) {
    return AccountModel.findById(id).session(session ?? null).lean();
  },

  countActiveAdmins(session: ClientSession) {
    return AccountModel.countDocuments({ role: "admin", status: "active", isDeleted: { $ne: true } }).session(session);
  },

  async create(data: RegisterAccountInput | CreateAdminAccountInput | Account, session?: ClientSession) {
    await AccountModel.init();
    if (session) {
      const accounts = await AccountModel.create([data], { session });
      return accounts[0]!;
    }
    return AccountModel.create(data);
  },

  updateById(id: string, data: UpdateAdminAccountInput, expectedRole: AccountRole, session?: ClientSession) {
    const update = { ...data, ...(data.phone !== undefined ? { phoneKey: normalizeAccountPhone(data.phone) } : {}) };
    return AccountModel.findOneAndUpdate({ _id: id, role: expectedRole, isDeleted: { $ne: true } }, {
      $set: update,
      ...(data.status !== undefined && data.status !== "active" ? { $inc: { authVersion: 1 } } : {}),
    }, {
      returnDocument: "after",
      runValidators: true,
      session,
    }).lean();
  },

  resetManagedPassword(id: string, passwordHash: string, session: ClientSession) {
    return AccountModel.findOneAndUpdate(
      { _id: id },
      { $set: { password: passwordHash, loginGuard: null }, $inc: { authVersion: 1 } },
      { returnDocument: "after", runValidators: true, session },
    ).lean();
  },

  resetPassword(id: string, passwordHash: string, session?: ClientSession, expectedEmail?: string) {
    return AccountModel.findOneAndUpdate(
      { _id: id, ...(expectedEmail ? { email: expectedEmail } : {}) }, { $set: { password: passwordHash, loginGuard: null }, $inc: { authVersion: 1 } },
      { returnDocument: "after", runValidators: true, ...(session ? { session } : {}) },
    ).lean();
  },
};
