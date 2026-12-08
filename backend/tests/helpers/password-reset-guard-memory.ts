import type { PasswordResetGuard, ResetCodeState, ResetPortal } from "../../src/interfaces/password-reset-guard.interface";
import { passwordResetGuardRepository } from "../../src/repositories/admin/password-reset-guard.repository";

/**
 * In-memory stand-in for passwordResetGuardRepository ("Quên mật khẩu" limits per email), with
 * the same conditional updates, so tests run without MongoDB. Call inside beforeEach;
 * jest.restoreAllMocks() undoes it. Each update checks and writes with no await in between,
 * like one MongoDB findOneAndUpdate.
 */
export function useMemoryResetGuard() {
  const guards = new Map<string, PasswordResetGuard>();
  const state = (value?: ResetCodeState | null) => (value ? { ...value } : null);
  const copy = (value?: PasswordResetGuard) => (value ? { ...value, admin: state(value.admin), user: state(value.user) } : null);

  jest.spyOn(passwordResetGuardRepository, "find").mockImplementation((key) => Promise.resolve(copy(guards.get(key))));
  jest.spyOn(passwordResetGuardRepository, "startWindow").mockImplementation((key, portal, now, endedBy, expiresAt) => {
    const current = guards.get(key);
    if (current && current.windowStartedAt > endedBy) return Promise.resolve(null);
    const next: PasswordResetGuard = { key, windowStartedAt: now, sent: 1, admin: null, user: null, expiresAt };
    next[portal] = { issuedAt: now, wrong: 0 };
    guards.set(key, next);
    return Promise.resolve(copy(next));
  });
  jest.spyOn(passwordResetGuardRepository, "addCode").mockImplementation((key, portal, now, rule) => {
    const current = guards.get(key);
    const code = current?.[portal];
    const mayAdd = current && current.windowStartedAt.getTime() === rule.windowStartedAt.getTime() && current.sent < rule.maxSent
      && (!code || code.issuedAt <= rule.waitedSince || code.wrong >= rule.maxWrong);
    if (!mayAdd) return Promise.resolve(null) as never;
    current.sent++;
    current[portal] = { issuedAt: now, wrong: 0 };
    return Promise.resolve(copy(current)) as never;
  });
  jest.spyOn(passwordResetGuardRepository, "addWrong").mockImplementation((key, portal, issuedAt, maxWrong) => {
    const code = guards.get(key)?.[portal];
    if (!code || code.issuedAt.getTime() !== new Date(issuedAt).getTime() || code.wrong >= maxWrong) return Promise.resolve(null) as never;
    code.wrong++;
    return Promise.resolve(copy(guards.get(key))) as never;
  });
  jest.spyOn(passwordResetGuardRepository, "remove").mockImplementation((key) => {
    const deleted = guards.delete(key);
    return Promise.resolve({ acknowledged: true, deletedCount: Number(deleted) }) as never;
  });

  return {
    guards,
    /** The one guard in the map (tests use a single email). */
    only(portal: ResetPortal) { return [...guards.values()][0]?.[portal] ?? null; },
    /** Moves every time in the map back, as if `ms` had passed. */
    age(ms: number) {
      for (const guard of guards.values()) {
        guard.windowStartedAt = new Date(guard.windowStartedAt.getTime() - ms);
        for (const portal of ["admin", "user"] as const) {
          const code = guard[portal];
          if (code) code.issuedAt = new Date(code.issuedAt.getTime() - ms);
        }
      }
    },
  };
}
