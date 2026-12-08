import Joi from "joi";
import { newPasswordSchema } from "./password.validate";
import { accountEmailSchema } from "./account.validate";

const mfaCode = Joi.string().trim().max(20).required()
  .messages({ "string.empty": "Vui lòng nhập mã xác thực.", "any.required": "Vui lòng nhập mã xác thực.", "string.max": "Mã xác thực không hợp lệ." });
const deviceName = Joi.string().trim().allow("").max(60).messages({ "string.max": "Tên điện thoại tối đa 60 ký tự." });

export const mfaVerifySchema = Joi.object({
  challengeToken: Joi.string().max(200).required().messages({ "any.required": "Phiên xác thực đã hết hạn. Vui lòng đăng nhập lại." }),
  code: mfaCode,
  deviceName,
});

/** Password + a current code: changing the phone, or new recovery codes. */
export const mfaOwnerCheckSchema = Joi.object({
  password: Joi.string().max(100).required().messages({ "string.empty": "Vui lòng nhập mật khẩu.", "any.required": "Vui lòng nhập mật khẩu." }),
  code: mfaCode,
});

export const mfaPhoneConfirmSchema = Joi.object({ code: mfaCode, deviceName });

export const loginSchema = Joi.object({
  // Only presence is checked: a wrong format answers like a wrong password.
  username: Joi.string().trim().lowercase().max(150).required()
    .messages({ "string.empty": "Vui lòng nhập tên đăng nhập.", "any.required": "Vui lòng nhập tên đăng nhập.", "string.max": "Tên đăng nhập hoặc mật khẩu không chính xác." }),
  // Validate existing credentials verbatim; new password policy is enforced when setting passwords.
  password: Joi.string().max(100).required(),
  rememberMe: Joi.boolean().default(false),
});

const VIETNAM_PHONE_PATTERN = /^0(?:3|5|7|8|9)\d{8}$/;
const VIETNAMESE_NAME_PATTERN = /^[\p{L}][\p{L}\p{M}'’.-]*(?:\s+[\p{L}][\p{L}\p{M}'’.-]*)*$/u;

const nameSchema = Joi.string()
  .trim()
  .min(2)
  .max(100)
  .pattern(VIETNAMESE_NAME_PATTERN)
  .required()
  .messages({
    "string.empty": "Họ và tên là bắt buộc.",
    "string.min": "Họ và tên phải có ít nhất 2 ký tự.",
    "string.max": "Họ và tên không được vượt quá 100 ký tự.",
    "string.pattern.base": "Họ và tên chỉ được chứa chữ cái, khoảng trắng, dấu nháy, dấu chấm hoặc gạch nối.",
    "any.required": "Họ và tên là bắt buộc.",
  });

const phoneSchema = Joi.string()
  .trim()
  .custom((value, helpers) => {
    const normalized = value.replace(/[\s.-]/g, "");
    return VIETNAM_PHONE_PATTERN.test(normalized)
      ? normalized
      : helpers.error("string.pattern.base");
  }, "Vietnamese phone number validation")
  .required()
  .messages({
    "string.empty": "Số điện thoại là bắt buộc.",
    "string.pattern.base": "Số điện thoại không hợp lệ.",
    "any.required": "Số điện thoại là bắt buộc.",
  });

const passwordSchema = newPasswordSchema.required();
const registrationEmailSchema = Joi.string().trim().lowercase().pattern(/^[a-z0-9._%+-]+@asiafnb\.com$/).max(150).required().messages({
  "string.empty": "Email là bắt buộc.",
  "string.min": "Email là bắt buộc.",
  "string.max": "Email không được vượt quá 150 ký tự.",
  "any.required": "Email là bắt buộc.",
});

export const registerAccountSchema = Joi.object({
  // The registration screen currently sends fullName and agreeTerms.
  name: nameSchema,
  email: registrationEmailSchema,
  phone: phoneSchema,
  password: passwordSchema,
  confirmPassword: Joi.string()
    .valid(Joi.ref("password"))
    .required()
    .strip()
    .messages({
      "any.only": "Xác nhận mật khẩu không khớp.",
      "string.empty": "Bạn cần xác nhận lại mật khẩu.",
      "any.required": "Bạn cần xác nhận lại mật khẩu.",
    }),
  termsAccepted: Joi.boolean()
    .valid(true)
    .required()
    .strip()
    .messages({
      "any.only": "Bạn cần đồng ý với Điều khoản dịch vụ và Chính sách bảo mật.",
      "any.required": "Bạn cần đồng ý với Điều khoản dịch vụ và Chính sách bảo mật.",
    }),
})
  .rename("fullName", "name", { alias: false, override: false })
  .rename("agreeTerms", "termsAccepted", { alias: false, override: false });
export const verifyRegistrationOtpSchema = Joi.object({
  email: registrationEmailSchema,
  code: Joi.string().pattern(/^\d{6}$/).required().messages({
    "string.empty": "Vui lòng nhập mã OTP.",
    "string.pattern.base": "Mã OTP phải gồm đúng 6 chữ số.",
    "any.required": "Vui lòng nhập mã OTP.",
  }),
});

export const resendRegistrationOtpSchema = Joi.object({
  email: registrationEmailSchema,
});
const passwordResetEmailSchema = Joi.string()
  .trim()
  .lowercase()
  .email()
  .max(150)
  .required()
  .messages({
    "string.empty": "Vui lòng nhập email đã đăng ký.",
    "string.email": "Email không hợp lệ.",
    "string.max": "Email không được vượt quá 150 ký tự.",
    "any.required": "Vui lòng nhập email đã đăng ký.",
  });

const otpCodeSchema = Joi.string()
  .pattern(/^\d{6}$/)
  .required()
  .messages({
    "string.empty": "Vui lòng nhập mã OTP.",
    "string.pattern.base": "Mã OTP phải gồm đúng 6 chữ số.",
    "any.required": "Vui lòng nhập mã OTP.",
  });

export const requestPasswordResetOtpSchema = Joi.object({
  email: passwordResetEmailSchema,
});

export const verifyPasswordResetOtpSchema = Joi.object({
  email: passwordResetEmailSchema,
  code: otpCodeSchema,
});

export const resetPasswordWithOtpSchema = Joi.object({
  email: passwordResetEmailSchema,
  code: otpCodeSchema,
  password: passwordSchema,
  confirmPassword: Joi.string()
    .valid(Joi.ref("password"))
    .required()
    .strip()
    .messages({
      "any.only": "Xác nhận mật khẩu không khớp.",
      "string.empty": "Vui lòng xác nhận lại mật khẩu.",
      "any.required": "Vui lòng xác nhận lại mật khẩu.",
    }),
});
export const requestPasswordChangeOtpSchema = Joi.object({
  currentPassword: Joi.string().max(100).required(),
  newPassword: newPasswordSchema.required(),
});
export const resendPasswordChangeOtpSchema = Joi.object({
  requestId: Joi.string().uuid().required(),
});
export const changePasswordSchema = Joi.object({
  requestId: Joi.string().uuid().required(),
  code: Joi.string().pattern(/^\d{6}$/).required(),
});

const emailChangeRequestIdSchema = Joi.string().uuid().required().messages({
  "any.required": "Thiếu phiên xác nhận đổi email. Vui lòng yêu cầu mã OTP mới.",
  "string.empty": "Thiếu phiên xác nhận đổi email. Vui lòng yêu cầu mã OTP mới.",
  "string.base": "Phiên xác nhận đổi email không hợp lệ.",
  "string.guid": "Phiên xác nhận đổi email không hợp lệ.",
});

export const requestEmailChangeOtpSchema = Joi.object({
  newEmail: accountEmailSchema.required().messages({
    "any.required": "Vui lòng nhập email mới.",
    "string.empty": "Vui lòng nhập email mới.",
    "string.base": "Email mới phải là địa chỉ email hợp lệ.",
  }),
}).required();
export const resendEmailChangeOtpSchema = Joi.object({
  requestId: emailChangeRequestIdSchema,
}).required();
export const changeEmailSchema = Joi.object({
  requestId: emailChangeRequestIdSchema,
  code: otpCodeSchema.messages({ "string.base": "Mã OTP phải gồm đúng 6 chữ số." }),
}).required();
