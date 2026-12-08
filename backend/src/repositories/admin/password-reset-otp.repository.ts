import mongoose, { type ClientSession } from "mongoose";
import type { PasswordResetOtp, PasswordResetOtpSnapshot } from "../../interfaces/password-reset-otp.interface";
import PasswordResetOtpModel from "../../models/password-reset-otp.model";
import { MAX_OTP_ATTEMPTS } from "../../config/otp.config";

function generation(snapshot: PasswordResetOtpSnapshot) {
  return { email: snapshot.email, otpHash: snapshot.otpHash, requestId: snapshot.requestId ?? { $exists: false } };
}

export const passwordResetOtpRepository = {
  findByEmail(email: string) {
    return PasswordResetOtpModel.findOne({ email: email.toLowerCase() }).select("+otpHash").lean();
  },

  /**
   * The new code replaces any earlier one (its wrong entries start over). Whether a new code may
   * be sent at all is decided first, per email (password-reset-guard.service.ts).
   */
  async reserve(data: Omit<PasswordResetOtp, "createdAt" | "updatedAt">) {
    await PasswordResetOtpModel.init();
    return PasswordResetOtpModel.findOneAndUpdate(
      { email: data.email.toLowerCase() },
      { $set: data },
      { returnDocument: "after", upsert: true, setDefaultsOnInsert: true },
    ).select("+otpHash").lean();
  },

  deleteRequest(snapshot: PasswordResetOtpSnapshot) {
    return PasswordResetOtpModel.deleteOne(generation(snapshot));
  },
  incrementAttempts(snapshot: PasswordResetOtpSnapshot, now: Date) {
    return PasswordResetOtpModel.findOneAndUpdate(
      { ...generation(snapshot), otpExpiresAt: { $gt: now }, otpAttempts: { $lt: MAX_OTP_ATTEMPTS } },
      { $inc: { otpAttempts: 1 } }, { returnDocument: "after" },
    ).select("+otpHash").lean();
  },
  consume(snapshot: PasswordResetOtpSnapshot, now: Date, session: ClientSession) {
    return PasswordResetOtpModel.findOneAndDelete(
      { ...generation(snapshot), otpExpiresAt: { $gt: now }, otpAttempts: { $lt: MAX_OTP_ATTEMPTS } }, { session },
    ).select("+otpHash").lean();
  },
  transaction<T>(work: (session: ClientSession) => Promise<T>) {
    return mongoose.connection.transaction(work, { readPreference: "primary" });
  },
};
