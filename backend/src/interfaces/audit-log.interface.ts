export const AUDIT_ACTIONS = [
  "permission_group.deleted",
  "account.created",
  "account.deleted",
  "account.locked",
  "account.unlocked",
  "account.soft_deleted",
  "account.restored",
  "account.permanently_deleted",
  "account.auto_locked",
  "account.auto_trashed",
  "account.updated",
  "account.password_reset",
  "account.mfa_enabled",
  "account.mfa_changed",
  "account.mfa_recovery_used",
  "account.mfa_recovery_regenerated",
  "account.mfa_reset",
  "account.mfa_failures",
  "session.revoked",
  "session.revoked_others",
  "session.revoked_all",
  "meeting.created",
  "meeting.updated",
  "meeting.deleted",
  "meeting.pending_revoked",
  "meeting.cancel_request_revoked",
  "employee.created",
  "employee.updated",
  "employee.soft_deleted",
  "employee.restored",
  "employee.permanently_deleted",
  "media.created",
  "media.updated",
  "media.soft_deleted",
  "media.restored",
  "media.permanently_deleted",
  "site_settings.updated",
  "feedback.updated",
  "feedback.deleted",
  "vehicle_booking.permanently_deleted",
] as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[number];

export interface AuditActor {
  accountId: string;
  name: string;
  email: string;
}

export interface AuditLog {
  actor: AuditActor;
  action: AuditAction;
  entityType: "employee" | "media" | "meeting" | "account" | "permission_group" | "site_settings" | "feedback" | "vehicle_booking";
  entityId: string;
  description: string;
  metadata?: Record<string, unknown>;
  createdAt?: Date;
}

export interface AuditLogListQuery {
  page?: string;
  limit?: string;
  action?: AuditAction;
}
