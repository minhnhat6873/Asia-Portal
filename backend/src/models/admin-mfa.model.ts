import { model, models, Schema } from "mongoose";

import type { AdminMfa, AdminMfaChallenge, AdminMfaGuard } from "../interfaces/admin-mfa.interface";

const mfaSchema = new Schema<AdminMfa>({
  accountId: { type: String, required: true, unique: true },
  secretEnc: { type: String, required: true, select: false },
  deviceName: { type: String, trim: true, maxlength: 60, default: "" },
  linkedAt: { type: Date, required: true },
  lastUsedStep: { type: Number, default: null },
  recoveryCodes: {
    type: [new Schema({ hash: { type: String, required: true }, usedAt: { type: Date, default: null } }, { _id: false })],
    default: [],
    select: false,
  },
  pending: {
    type: new Schema({ secretEnc: { type: String, required: true }, expiresAt: { type: Date, required: true } }, { _id: false }),
    default: null,
    select: false,
  },
}, { timestamps: true, versionKey: false });

const challengeSchema = new Schema<AdminMfaChallenge>({
  tokenHash: { type: String, required: true, unique: true },
  accountId: { type: String, required: true, index: true },
  authVersion: { type: Number, required: true },
  rememberMe: { type: Boolean, default: false },
  setupSecretEnc: { type: String, default: null, select: false },
  // MongoDB removes it on its own once expired.
  expiresAt: { type: Date, required: true, index: { expires: 0 } },
  ipAddress: { type: String, maxlength: 64 },
  userAgent: { type: String, maxlength: 400 },
}, { timestamps: true, versionKey: false });

const guardSchema = new Schema<AdminMfaGuard>({
  accountId: { type: String, required: true, unique: true },
  count: { type: Number, default: 0 },
  level: { type: Number, default: 0 },
  waitUntil: { type: Date, default: null },
  lastFailedAt: { type: Date, default: null },
}, { timestamps: true, versionKey: false });

export const AdminMfaGuardModel = models.AdminMfaGuard || model<AdminMfaGuard>("AdminMfaGuard", guardSchema);
export const AdminMfaModel = models.AdminMfa || model<AdminMfa>("AdminMfa", mfaSchema);
export const AdminMfaChallengeModel = models.AdminMfaChallenge || model<AdminMfaChallenge>("AdminMfaChallenge", challengeSchema);
