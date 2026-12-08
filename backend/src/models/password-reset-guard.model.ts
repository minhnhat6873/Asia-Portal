import { model, models, Schema } from "mongoose";
import type { PasswordResetGuard } from "../interfaces/password-reset-guard.interface";

const codeState = new Schema({ issuedAt: { type: Date, required: true }, wrong: { type: Number, default: 0 } }, { _id: false });

const schema = new Schema<PasswordResetGuard>({
  key: { type: String, required: true, unique: true },
  windowStartedAt: { type: Date, required: true },
  sent: { type: Number, required: true, default: 0 },
  admin: { type: codeState, default: null },
  user: { type: codeState, default: null },
  expiresAt: { type: Date, required: true, index: { expires: 0 } },
}, { versionKey: false, collection: "password_reset_guards" });

const PasswordResetGuardModel = models.PasswordResetGuard || model<PasswordResetGuard>("PasswordResetGuard", schema);
export default PasswordResetGuardModel;
