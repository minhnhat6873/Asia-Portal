import { apiGet, apiPost, apiPatch, refreshApiSession } from "@/services/api";

export interface AuthenticatedAdmin {
  id: string;
  name: string;
  email: string;
  phone?: string;
  status?: "pending" | "active" | "inactive";
  role: "admin" | "manager";
  permissions: string[];
  /** Own picture, else the HR photo, else "". */
  avatar?: string;
}

export interface LoginPayload {
  username: string;
  password: string;
  rememberMe: boolean;
}

/** Sign-in step 1 answer: the password was right, now the authenticator code is needed. */
export interface AdminMfaChallenge {
  mfaRequired: true;
  /** First admin sign-in: a phone must be linked (QR code below). */
  setupRequired: boolean;
  challengeToken: string;
  expiresInSeconds: number;
  setup?: { secret: string; otpauthUrl: string; accountLabel: string };
}

export interface AdminMfaLoginResult {
  admin: AuthenticatedAdmin;
  /** Only right after linking a phone: shown once, the person must keep them. */
  recoveryCodes?: string[];
  usedRecoveryCode?: boolean;
  recoveryCodesLeft?: number;
}

export function loginAdmin(payload: LoginPayload): Promise<AdminMfaChallenge> {
  return apiPost<AdminMfaChallenge>("/admin/auth/login", payload);
}

export function verifyAdminMfa(challengeToken: string, code: string, deviceName?: string): Promise<AdminMfaLoginResult> {
  return apiPost<AdminMfaLoginResult>("/admin/auth/mfa/verify", { challengeToken, code, ...(deviceName !== undefined ? { deviceName } : {}) });
}

export interface AdminMfaStatus { enabled: boolean; deviceName: string; linkedAt: string | null; recoveryCodesLeft: number }
export interface AdminMfaSetup { secret: string; otpauthUrl: string; accountLabel: string; expiresInSeconds: number }

export function getAdminMfaStatus(signal?: AbortSignal): Promise<AdminMfaStatus> {
  return apiGet<AdminMfaStatus>("/admin/auth/mfa", signal);
}
export function startAdminMfaPhoneChange(password: string, code: string): Promise<AdminMfaSetup> {
  return apiPost<AdminMfaSetup>("/admin/auth/mfa/change-phone", { password, code });
}
export function confirmAdminMfaPhoneChange(code: string, deviceName: string): Promise<AdminMfaStatus> {
  return apiPost<AdminMfaStatus>("/admin/auth/mfa/change-phone/confirm", { code, deviceName });
}
export function regenerateAdminMfaRecoveryCodes(password: string, code: string): Promise<{ recoveryCodes: string[] }> {
  return apiPost<{ recoveryCodes: string[] }>("/admin/auth/mfa/recovery-codes", { password, code });
}

export function getCurrentAdmin(signal?: AbortSignal): Promise<AuthenticatedAdmin> {
  return apiGet<AuthenticatedAdmin>("/admin/auth/me", signal);
}

export function refreshAdminSession(signal?: AbortSignal): Promise<AuthenticatedAdmin> {
  return refreshApiSession<AuthenticatedAdmin>(signal);
}

export function logoutAdmin(): Promise<void> {
  return apiPost<void>("/admin/auth/logout", {});
}

export function getAdminRoleLabel(role: AuthenticatedAdmin["role"]): string {
  return role === "admin" ? "Toàn quyền Admin" : "Quản lý";
}
export interface PasswordChangeOtpRequest {
  requestId: string;
  email: string;
  expiresInSeconds: number;
  resendAfterSeconds: number;
}
export function requestAdminPasswordChangeOtp(currentPassword: string, newPassword: string): Promise<PasswordChangeOtpRequest> {
  return apiPost("/admin/auth/password/request-otp", { currentPassword, newPassword });
}
export function resendAdminPasswordChangeOtp(requestId: string): Promise<PasswordChangeOtpRequest> {
  return apiPost("/admin/auth/password/resend-otp", { requestId });
}
export function changeAdminPassword(requestId: string, code: string): Promise<void> {
  return apiPatch<void>("/admin/auth/password", { requestId, code });
}

export function requestAdminEmailChangeOtp(newEmail: string): Promise<PasswordChangeOtpRequest> {
  return apiPost("/admin/auth/email/request-otp", { newEmail });
}
export function resendAdminEmailChangeOtp(requestId: string): Promise<PasswordChangeOtpRequest> {
  return apiPost("/admin/auth/email/resend-otp", { requestId });
}
export function changeAdminEmail(requestId: string, code: string): Promise<{ email: string }> {
  return apiPatch("/admin/auth/email", { requestId, code });
}
