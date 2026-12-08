import bcrypt from "bcryptjs";

import type { AuthenticatedAccount, LoginInput } from "../../interfaces/account.interface";
import type { AdminMfaStatus } from "../../interfaces/admin-mfa.interface";
import type { SessionClientInfo } from "../../interfaces/auth-session.interface";
import { adminAccountRepository } from "../../repositories/admin/account.repository";
import { adminMfaRepository } from "../../repositories/admin/admin-mfa.repository";
import { authSessionRepository } from "../../repositories/admin/auth-session.repository";
import { AppError } from "../../utils/errors/AppError";
import { generateTotpSecret, totpUri, verifyTotp } from "../../utils/auth/totp";
import {
  decryptTotpSecret,
  encryptTotpSecret,
  generateRecoveryCodes,
  hashChallengeToken,
  hashRecoveryCode,
  looksLikeRecoveryCode,
  newChallengeToken,
} from "../../utils/auth/mfaSecrets";
import { adminAuthService } from "./auth.service";
import { auditLogService } from "./audit-log.service";
import { auditLogRepository } from "../../repositories/admin/audit-log.repository";
import { emailService } from "../notification/email.service";
import { LOGIN_FAILS_PER_ROUND, LOGIN_GUARD_RESET_MS, LOGIN_WAIT_MINUTES } from "../../config/login-guard.config";
import { lockedByFailures } from "./login-guard.service";
import { describeSessionClient } from "../../utils/account/sessionClient";

const MFA_AUDIT_ACTIONS = ["account.mfa_enabled", "account.mfa_changed", "account.mfa_recovery_used", "account.mfa_recovery_regenerated", "account.mfa_reset", "account.mfa_failures"] as const;

/**
 * Two-step sign-in for the admin portal (TOTP, Google / Microsoft Authenticator).
 * Every admin-portal account needs it: the first sign-in links a phone, later sign-ins
 * ask for its 6-digit code (or a one-time recovery code). The user portal is unchanged.
 */
export const MFA_CHALLENGE_TTL_MS = 5 * 60_000;
const PENDING_TTL_MS = 10 * 60_000;

const expired = () => new AppError(401, "Phiên xác thực đã hết hạn. Vui lòng đăng nhập lại.");
const actorOf = (account: AuthenticatedAccount) => ({ accountId: account.id, name: account.name, email: account.email });
const freshCodes = () => {
  const codes = generateRecoveryCodes();
  return { codes, stored: codes.map((code) => ({ hash: hashRecoveryCode(code), usedAt: null })) };
};
const cleanDeviceName = (name?: string) => (name ?? "").trim().slice(0, 60);

/**
 * Checks a code against the linked phone or, when it looks like one, a recovery code.
 * A phone code is accepted once only (its 30-second step is claimed).
 */
async function checkSecondFactor(accountId: string, code: string): Promise<{ ok: false } | { ok: true; recovery: boolean; recoveryCodesLeft?: number }> {
  const mfa = await adminMfaRepository.findByAccountWithSecrets(accountId);
  if (!mfa) return { ok: false };
  if (looksLikeRecoveryCode(code)) {
    const used = await adminMfaRepository.useRecoveryCode(accountId, hashRecoveryCode(code));
    return used ? { ok: true, recovery: true, recoveryCodesLeft: used.recoveryCodes.filter((entry) => !entry.usedAt).length } : { ok: false };
  }
  const step = verifyTotp(decryptTotpSecret(mfa.secretEnc), code, { lastUsedStep: mfa.lastUsedStep });
  if (step === null || !(await adminMfaRepository.claimStep(accountId, step))) return { ok: false };
  return { ok: true, recovery: false };
}

type CodeOwner = { id: string; name: string; email: string; role?: string };
type CodeContext = SessionClientInfo & { where: "login" | "settings" };
const formatTime = (value: Date) => new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric" }).format(value);

/**
 * Wrong authenticator codes follow the wrong-password rounds (login-guard.config.ts):
 * 5 wrong → wait 10 minutes, 5 more → 30 minutes, 5 more → the account is locked. The
 * counter is per account (any IP) and only a correct code clears it, not a correct
 * password: knowing the password does not buy fresh guesses.
 */
async function assertMayEnterCode(accountId: string, now = new Date()) {
  const guard = await adminMfaRepository.findGuard(accountId);
  if (guard?.waitUntil && guard.waitUntil > now) {
    const minutes = Math.max(1, Math.ceil((guard.waitUntil.getTime() - now.getTime()) / 60_000));
    throw new AppError(429, `Bạn đã nhập sai mã xác thực nhiều lần. Vui lòng thử lại sau ${minutes} phút.`);
  }
}

/**
 * Password right, code wrong several times: the password has probably leaked. The owner
 * gets an email and it goes into the account's two-step history.
 */
async function warnOwner(owner: CodeOwner, context: CodeContext, outcome: { waitMinutes: number } | { locked: true }) {
  const client = describeSessionClient(context);
  const consequence = "locked" in outcome
    ? "Tài khoản đã bị khóa. Cần quản trị viên mở khóa."
    : `Tạm chặn nhập mã ${outcome.waitMinutes} phút.`;
  await auditLogService.record({
    actor: { accountId: owner.id, name: owner.name, email: owner.email },
    action: "account.mfa_failures", entityType: "account", entityId: owner.id,
    description: `Nhập sai mã xác thực ${LOGIN_FAILS_PER_ROUND} lần ${context.where === "login" ? "khi đăng nhập" : "trong trang tài khoản"}. ${consequence}`,
    metadata: { where: context.where, ipAddress: client.ipAddress ?? "", browser: client.browser ?? "", operatingSystem: client.operatingSystem ?? "", locked: "locked" in outcome },
  });
  try {
    await emailService.sendNotice(owner.email, {
      subject: "[Cảnh báo bảo mật] Mã xác thực 2 bước bị nhập sai nhiều lần",
      heading: context.where === "login"
        ? "Có người đã nhập đúng mật khẩu của bạn nhưng sai mã xác thực nhiều lần"
        : "Có người nhập sai mã xác thực nhiều lần trong trang tài khoản của bạn",
      greeting: `Xin chào ${owner.name},`,
      rows: [
        ["Thời điểm", formatTime(new Date())],
        ["Địa chỉ IP", client.ipAddress || "Không rõ"],
        ["Thiết bị", [client.browser, client.operatingSystem].filter(Boolean).join(" · ") || "Không rõ"],
        ["Kết quả", consequence],
      ],
      footer: "Nếu không phải bạn, mật khẩu của bạn có thể đã bị lộ: hãy đổi mật khẩu ngay và báo bộ phận IT ngay. Nếu là bạn, kiểm tra giờ trên điện thoại và mở đúng mục Asia Portal trong ứng dụng Authenticator.",
    });
  } catch (error) {
    // The block itself must not fail because the mail server is down.
    console.error("Không gửi được email cảnh báo sai mã xác thực.", error);
  }
}

/**
 * A phone was linked (first sign-in) or replaced: the owner is told by email, so a link
 * made by someone who only stole the password does not go unnoticed.
 */
async function notifyLinked(owner: CodeOwner, deviceName: string, context: SessionClientInfo, kind: "linked" | "changed") {
  const client = describeSessionClient(context);
  try {
    await emailService.sendNotice(owner.email, {
      subject: kind === "linked" ? "[Bảo mật] Tài khoản của bạn vừa bật xác thực 2 bước" : "[Bảo mật] Tài khoản của bạn vừa đổi điện thoại xác thực 2 bước",
      heading: kind === "linked" ? "Tài khoản của bạn vừa liên kết với một điện thoại" : "Tài khoản của bạn vừa đổi sang điện thoại mới",
      greeting: `Xin chào ${owner.name},`,
      rows: [
        ["Điện thoại", deviceName || "Không đặt tên"],
        ["Thời điểm", formatTime(new Date())],
        ["Địa chỉ IP", client.ipAddress || "Không rõ"],
        ["Thiết bị đăng nhập", [client.browser, client.operatingSystem].filter(Boolean).join(" · ") || "Không rõ"],
      ],
      footer: kind === "linked"
        ? "Từ nay mỗi lần đăng nhập trang quản trị cần mã 6 số trên điện thoại này. Nếu không phải bạn làm, hãy báo bộ phận IT ngay để khóa tài khoản và đặt lại xác thực 2 bước."
        : "Điện thoại cũ không dùng được nữa. Nếu không phải bạn làm, hãy báo bộ phận IT ngay để khóa tài khoản và đặt lại xác thực 2 bước.",
    });
  } catch (error) {
    console.error("Không gửi được email báo liên kết xác thực 2 bước.", error);
  }
}

/** Counts a wrong code; always throws the error to show. */
async function recordWrongCode(owner: CodeOwner, context: CodeContext, message: string): Promise<never> {
  const now = new Date();
  const guard = await adminMfaRepository.addGuardFailure(owner.id, now, LOGIN_GUARD_RESET_MS);
  const lastRound = guard.level >= LOGIN_WAIT_MINUTES.length;
  if (guard.count < LOGIN_FAILS_PER_ROUND) {
    const left = LOGIN_FAILS_PER_ROUND - guard.count;
    throw new AppError(400, `${message} Còn ${left} lần thử${lastRound ? " trước khi tài khoản bị khóa" : ""}.`, { code: message });
  }
  if (lastRound) {
    // Only the request that closes the round locks and warns (parallel ones just get the error).
    if (await adminMfaRepository.closeGuardRound(owner.id, guard.level, LOGIN_FAILS_PER_ROUND, null)) {
      await adminAccountRepository.lockForMfaFailures(owner.id, now);
      await adminMfaRepository.clearGuard(owner.id);
      await adminMfaRepository.removeChallengesOf(owner.id);
      await warnOwner(owner, context, { locked: true });
    }
    throw lockedByFailures(owner.role);
  }
  const waitMinutes = LOGIN_WAIT_MINUTES[guard.level as 0 | 1];
  if (await adminMfaRepository.closeGuardRound(owner.id, guard.level, LOGIN_FAILS_PER_ROUND, new Date(now.getTime() + waitMinutes * 60_000))) {
    await adminMfaRepository.removeChallengesOf(owner.id);
    await warnOwner(owner, context, { waitMinutes });
  }
  throw new AppError(429, `Bạn đã nhập sai mã xác thực ${LOGIN_FAILS_PER_ROUND} lần. Vui lòng thử lại sau ${waitMinutes} phút.`);
}

/** Self-service changes ask again for the password and a code: an unattended open tab is not enough. */
async function confirmOwner(account: AuthenticatedAccount, password: string, code: string, client: SessionClientInfo = {}) {
  const stored = await adminAccountRepository.findByIdWithPassword(account.id);
  if (!stored || !(await bcrypt.compare(password, stored.password))) {
    throw new AppError(400, "Mật khẩu không chính xác.", { password: "Mật khẩu không chính xác." });
  }
  await assertMayEnterCode(account.id);
  const check = await checkSecondFactor(account.id, code);
  if (!check.ok) return recordWrongCode(account, { ...client, where: "settings" }, "Mã xác thực không đúng hoặc đã được dùng.");
  await adminMfaRepository.clearGuard(account.id);
  return check;
}

export const adminMfaService = {
  /** Sign-in step 1: the password is right, so a short-lived challenge for the code is opened. No session yet. */
  async startLogin(data: LoginInput, client: SessionClientInfo = {}) {
    const account = await adminAuthService.verifyPassword(data);
    // Still waiting after too many wrong codes: no new challenge.
    await assertMayEnterCode(account.id);
    const linked = await adminMfaRepository.findByAccount(account.id);
    const { token, hash } = newChallengeToken();
    const secret = linked ? null : generateTotpSecret();
    await adminMfaRepository.createChallenge({
      tokenHash: hash, accountId: account.id, authVersion: account.authVersion, rememberMe: Boolean(data.rememberMe),
      setupSecretEnc: secret ? encryptTotpSecret(secret) : null,
      expiresAt: new Date(Date.now() + MFA_CHALLENGE_TTL_MS),
      ipAddress: client.ipAddress?.slice(0, 64), userAgent: client.userAgent?.slice(0, 400),
    });
    return {
      mfaRequired: true as const,
      setupRequired: !linked,
      challengeToken: token,
      expiresInSeconds: MFA_CHALLENGE_TTL_MS / 1000,
      ...(secret ? { setup: { secret, otpauthUrl: totpUri(secret, account.email), accountLabel: account.email } } : {}),
    };
  },

  /**
   * Sign-in step 2: the code from the app (or a recovery code). On the first sign-in the
   * code confirms the new link and ten recovery codes are returned, shown only this once.
   */
  async verifyLogin(input: { challengeToken: string; code: string; deviceName?: string }, client: SessionClientInfo = {}) {
    const hash = hashChallengeToken(input.challengeToken);
    const challenge = await adminMfaRepository.findChallenge(hash);
    if (!challenge) throw expired();
    const account = await adminAccountRepository.findActiveById(challenge.accountId);
    // Locked, deleted, or the password changed since step 1.
    if (!account || (account.authVersion ?? 0) !== challenge.authVersion) {
      await adminMfaRepository.consumeChallenge(hash);
      throw expired();
    }

    await assertMayEnterCode(challenge.accountId);
    const owner = { id: challenge.accountId, name: account.name, email: account.email, role: account.role };
    const wrong = (message: string) => recordWrongCode(owner, { ...client, where: "login" }, message);

    let extra: { recoveryCodes?: string[]; usedRecoveryCode?: boolean; recoveryCodesLeft?: number } = {};
    if (challenge.setupSecretEnc) {
      const step = verifyTotp(decryptTotpSecret(challenge.setupSecretEnc), input.code);
      if (step === null) return wrong("Mã không đúng. Kiểm tra lại mã 6 số trong ứng dụng.");
      if (!(await adminMfaRepository.consumeChallenge(hash))) throw expired();
      const { codes, stored } = freshCodes();
      await adminMfaRepository.link(challenge.accountId, { secretEnc: challenge.setupSecretEnc, deviceName: cleanDeviceName(input.deviceName), lastUsedStep: step, recoveryCodes: stored });
      await auditLogService.record({
        actor: { accountId: challenge.accountId, name: account.name, email: account.email },
        action: "account.mfa_enabled", entityType: "account", entityId: challenge.accountId,
        description: "Bật xác thực 2 bước (liên kết ứng dụng Authenticator).",
        metadata: { deviceName: cleanDeviceName(input.deviceName) },
      });
      await notifyLinked(owner, cleanDeviceName(input.deviceName), client, "linked");
      extra = { recoveryCodes: codes };
    } else {
      const check = await checkSecondFactor(challenge.accountId, input.code);
      if (!check.ok) {
        return wrong(looksLikeRecoveryCode(input.code)
          ? "Mã khôi phục không đúng hoặc đã dùng rồi."
          : "Mã không đúng hoặc đã được dùng. Đợi mã mới trong ứng dụng rồi thử lại.");
      }
      if (!(await adminMfaRepository.consumeChallenge(hash))) throw expired();
      if (check.recovery) {
        extra = { usedRecoveryCode: true, recoveryCodesLeft: check.recoveryCodesLeft };
        await auditLogService.record({
          actor: { accountId: challenge.accountId, name: account.name, email: account.email },
          action: "account.mfa_recovery_used", entityType: "account", entityId: challenge.accountId,
          description: "Đăng nhập trang quản trị bằng mã khôi phục.",
          metadata: { recoveryCodesLeft: check.recoveryCodesLeft },
        });
      }
    }

    // A correct code ends the wrong-code rounds.
    await adminMfaRepository.clearGuard(challenge.accountId);
    const session = await adminAuthService.issueSession(challenge.accountId, challenge.authVersion, challenge.rememberMe, client);
    return { ...session, rememberMe: challenge.rememberMe, ...extra };
  },

  async status(accountId: string): Promise<AdminMfaStatus> {
    const mfa = await adminMfaRepository.findByAccountWithSecrets(accountId);
    if (!mfa) return { enabled: false, deviceName: "", linkedAt: null, recoveryCodesLeft: 0 };
    return { enabled: true, deviceName: mfa.deviceName, linkedAt: mfa.linkedAt, recoveryCodesLeft: mfa.recoveryCodes.filter((entry) => !entry.usedAt).length };
  },

  /** "Đổi điện thoại", step 1: password + a code from the current phone (or a recovery code) → a new QR code. */
  async startPhoneChange(account: AuthenticatedAccount, input: { password: string; code: string }, client: SessionClientInfo = {}) {
    await confirmOwner(account, input.password, input.code, client);
    const secret = generateTotpSecret();
    await adminMfaRepository.setPending(account.id, { secretEnc: encryptTotpSecret(secret), expiresAt: new Date(Date.now() + PENDING_TTL_MS) });
    return { secret, otpauthUrl: totpUri(secret, account.email), accountLabel: account.email, expiresInSeconds: PENDING_TTL_MS / 1000 };
  },

  /**
   * Step 2: a code from the new phone. Only now is the old phone replaced, so stopping
   * halfway keeps the old phone working. Recovery codes stay the same.
   */
  async confirmPhoneChange(account: AuthenticatedAccount, input: { code: string; deviceName?: string }, client: SessionClientInfo = {}) {
    const mfa = await adminMfaRepository.findByAccountWithSecrets(account.id);
    const pending = mfa?.pending;
    if (!pending || pending.expiresAt <= new Date()) throw new AppError(400, "Đã quá thời gian liên kết điện thoại mới. Vui lòng bắt đầu lại.");
    const step = verifyTotp(decryptTotpSecret(pending.secretEnc), input.code);
    if (step === null) throw new AppError(400, "Mã không đúng. Nhập mã 6 số đang hiện trên điện thoại mới.", { code: "Mã không đúng." });
    await adminMfaRepository.link(account.id, { secretEnc: pending.secretEnc, deviceName: cleanDeviceName(input.deviceName), lastUsedStep: step });
    await auditLogService.record({
      actor: actorOf(account), action: "account.mfa_changed", entityType: "account", entityId: account.id,
      description: "Đổi điện thoại xác thực 2 bước.", metadata: { deviceName: cleanDeviceName(input.deviceName) },
    });
    await notifyLinked(account, cleanDeviceName(input.deviceName), client, "changed");
    return this.status(account.id);
  },

  /** New set of ten recovery codes; every earlier one stops working. */
  async regenerateRecoveryCodes(account: AuthenticatedAccount, input: { password: string; code: string }, client: SessionClientInfo = {}) {
    await confirmOwner(account, input.password, input.code, client);
    const { codes, stored } = freshCodes();
    await adminMfaRepository.replaceRecoveryCodes(account.id, stored);
    await auditLogService.record({
      actor: actorOf(account), action: "account.mfa_recovery_regenerated", entityType: "account", entityId: account.id,
      description: "Tạo lại bộ mã khôi phục xác thực 2 bước.",
    });
    return { recoveryCodes: codes };
  },

  /**
   * Admin gốc's view of someone else's two-step sign-in: the phone, and its history
   * (linked, phone changed, recovery code used, reset by whom) from the audit log.
   */
  async accountOverview(actor: AuthenticatedAccount, targetId: string) {
    if (actor.role !== "admin") throw new AppError(403, "Chỉ Admin gốc được xem xác thực 2 bước của tài khoản khác.");
    if (!/^[a-f0-9]{24}$/i.test(targetId)) throw new AppError(400, "ID tài khoản không hợp lệ");
    const [status, entries] = await Promise.all([this.status(targetId), auditLogRepository.findForEntity(targetId, MFA_AUDIT_ACTIONS, 30)]);
    return {
      status,
      history: (entries as { _id: unknown; action: string; actor: { name: string; email: string }; description: string; metadata?: Record<string, unknown>; createdAt?: Date }[])
        .map((entry) => ({ id: String(entry._id), action: entry.action, at: entry.createdAt ?? null, by: { name: entry.actor.name, email: entry.actor.email }, description: entry.description, deviceName: typeof entry.metadata?.deviceName === "string" ? entry.metadata.deviceName : "" })),
    };
  },

  /**
   * Admin gốc removes someone's link (lost phone and lost recovery codes). That person
   * links a phone again at the next sign-in. All their sessions end. Not for oneself: a
   * stolen password alone must never remove the second step.
   */
  async reset(actor: AuthenticatedAccount, targetId: string) {
    if (actor.role !== "admin") throw new AppError(403, "Chỉ Admin gốc được đặt lại xác thực 2 bước.");
    if (actor.id === targetId) throw new AppError(400, "Không thể tự đặt lại xác thực 2 bước của chính mình. Hãy nhờ một Admin gốc khác, hoặc dùng mã khôi phục.");
    if (!/^[a-f0-9]{24}$/i.test(targetId)) throw new AppError(400, "ID tài khoản không hợp lệ");
    const target = await adminAccountRepository.findById(targetId);
    if (!target) throw new AppError(404, "Không tìm thấy tài khoản.");
    const removed = await adminMfaRepository.remove(targetId);
    await adminMfaRepository.removeChallengesOf(targetId);
    const updated = await adminAccountRepository.revokeAllSessions(targetId);
    if (updated) await authSessionRepository.revokeOlderVersions(targetId, updated.authVersion ?? 0).catch(() => undefined);
    await auditLogService.record({
      actor: actorOf(actor), action: "account.mfa_reset", entityType: "account", entityId: targetId,
      description: `Đặt lại xác thực 2 bước cho ${target.name} (${target.email}).`,
      metadata: { hadLink: (removed.deletedCount ?? 0) > 0 },
    });
    return { id: targetId };
  },
};
