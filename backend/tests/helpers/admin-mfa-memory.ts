import type { AdminMfa, AdminMfaChallenge, AdminMfaGuard } from "../../src/interfaces/admin-mfa.interface";
import { adminMfaRepository } from "../../src/repositories/admin/admin-mfa.repository";
import { auditLogService } from "../../src/services/admin/audit-log.service";
import { emailService } from "../../src/services/notification/email.service";
import { totpCode, totpStep } from "../../src/utils/auth/totp";

/**
 * In-memory stand-in for adminMfaRepository (two-step sign-in), so auth tests run without
 * MongoDB. Call inside beforeEach; jest.restoreAllMocks() undoes it.
 */
export function useMemoryMfa() {
  const links = new Map<string, AdminMfa>();
  const challenges = new Map<string, AdminMfaChallenge>();
  const guards = new Map<string, AdminMfaGuard>();
  const email = jest.spyOn(emailService, "sendNotice").mockResolvedValue(undefined);
  // Plain copies (structuredClone makes Dates Jest's expect.any(Date) does not recognise).
  const copy = (value: AdminMfa | undefined): AdminMfa | null => (value
    ? { ...value, recoveryCodes: value.recoveryCodes.map((code) => ({ ...code })), pending: value.pending ? { ...value.pending } : null }
    : null);
  const audit = jest.spyOn(auditLogService, "record").mockResolvedValue(undefined);

  jest.spyOn(adminMfaRepository, "findByAccount").mockImplementation((id) => Promise.resolve(copy(links.get(id))) as never);
  jest.spyOn(adminMfaRepository, "findByAccountWithSecrets").mockImplementation((id) => Promise.resolve(copy(links.get(id))) as never);
  jest.spyOn(adminMfaRepository, "linkedAccountIds").mockImplementation((ids) => Promise.resolve(new Set(ids.filter((id) => links.has(id)))));
  jest.spyOn(adminMfaRepository, "link").mockImplementation((accountId, data) => {
    const previous = links.get(accountId);
    const next: AdminMfa = { accountId, secretEnc: data.secretEnc, deviceName: data.deviceName, linkedAt: new Date(), lastUsedStep: data.lastUsedStep, recoveryCodes: data.recoveryCodes ?? previous?.recoveryCodes ?? [], pending: null };
    links.set(accountId, next);
    return Promise.resolve(copy(next)) as never;
  });
  jest.spyOn(adminMfaRepository, "claimStep").mockImplementation((accountId, step) => {
    const link = links.get(accountId);
    if (!link || (link.lastUsedStep !== null && link.lastUsedStep >= step)) return Promise.resolve(null) as never;
    link.lastUsedStep = step;
    return Promise.resolve(copy(link)) as never;
  });
  jest.spyOn(adminMfaRepository, "useRecoveryCode").mockImplementation((accountId, hash) => {
    const entry = links.get(accountId)?.recoveryCodes.find((code) => code.hash === hash && !code.usedAt);
    if (!entry) return Promise.resolve(null) as never;
    entry.usedAt = new Date();
    return Promise.resolve(copy(links.get(accountId))) as never;
  });
  jest.spyOn(adminMfaRepository, "replaceRecoveryCodes").mockImplementation((accountId, codes) => {
    const link = links.get(accountId);
    if (link) link.recoveryCodes = codes;
    return Promise.resolve(copy(link)) as never;
  });
  jest.spyOn(adminMfaRepository, "setPending").mockImplementation((accountId, pending) => {
    const link = links.get(accountId);
    if (link) link.pending = pending;
    return Promise.resolve(copy(link)) as never;
  });
  jest.spyOn(adminMfaRepository, "remove").mockImplementation((accountId) => Promise.resolve({ deletedCount: links.delete(accountId) ? 1 : 0 }) as never);
  jest.spyOn(adminMfaRepository, "createChallenge").mockImplementation((data) => {
    challenges.set(data.tokenHash, { ...data });
    return Promise.resolve(data) as never;
  });
  jest.spyOn(adminMfaRepository, "findGuard").mockImplementation((accountId) => Promise.resolve(guards.has(accountId) ? { ...guards.get(accountId)! } : null));
  jest.spyOn(adminMfaRepository, "addGuardFailure").mockImplementation((accountId, at, resetAfterMs) => {
    const guard = guards.get(accountId) ?? { accountId, count: 0, level: 0, waitUntil: null, lastFailedAt: null };
    if (guard.lastFailedAt && guard.lastFailedAt.getTime() < at.getTime() - resetAfterMs) Object.assign(guard, { count: 0, level: 0, waitUntil: null });
    guard.count += 1; guard.lastFailedAt = at;
    guards.set(accountId, guard);
    return Promise.resolve({ ...guard });
  });
  jest.spyOn(adminMfaRepository, "closeGuardRound").mockImplementation((accountId, level, fullCount, waitUntil) => {
    const guard = guards.get(accountId);
    if (!guard || guard.level !== level || guard.count < fullCount) return Promise.resolve(null);
    Object.assign(guard, { count: 0, level: level + 1, waitUntil });
    return Promise.resolve({ ...guard });
  });
  jest.spyOn(adminMfaRepository, "clearGuard").mockImplementation((accountId) => Promise.resolve({ deletedCount: guards.delete(accountId) ? 1 : 0 }) as never);
  jest.spyOn(adminMfaRepository, "findChallenge").mockImplementation((hash) => {
    const challenge = challenges.get(hash);
    return Promise.resolve(challenge && challenge.expiresAt > new Date() ? { ...challenge } : null) as never;
  });
  jest.spyOn(adminMfaRepository, "consumeChallenge").mockImplementation((hash) => Promise.resolve(challenges.delete(hash)));
  jest.spyOn(adminMfaRepository, "removeChallengesOf").mockImplementation((accountId) => {
    for (const [hash, challenge] of challenges) if (challenge.accountId === accountId) challenges.delete(hash);
    return Promise.resolve({ deletedCount: 0 }) as never;
  });
  return { links, challenges, guards, audit, email };
}

/** The code an authenticator app would show right now for this base32 secret. */
export const currentCode = (secret: string, offsetSteps = 0) => totpCode(secret, totpStep() + offsetSteps);
