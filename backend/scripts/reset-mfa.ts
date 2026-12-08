import "dotenv/config";

import mongoose from "mongoose";

import { connectDatabase } from "../src/config/database.config";
import AccountModel from "../src/models/account.model";
import AuthSessionModel from "../src/models/auth-session.model";
import { AdminMfaChallengeModel, AdminMfaModel } from "../src/models/admin-mfa.model";
import { auditLogService } from "../src/services/admin/audit-log.service";

/**
 * Last resort, run on the server only (SSH): removes two-step sign-in for one account,
 * e.g. when every Admin gốc lost both the phone and the recovery codes. That person links
 * a phone again at the next admin sign-in. There is deliberately no web button for this.
 *
 *   yarn mfa:reset --email someone@asiafnb.com
 *   yarn mfa:reset --all     (everyone: after OTP_SECRET was changed)
 */
async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const all = args.includes("--all");
  const emailIndex = args.indexOf("--email");
  const email = emailIndex >= 0 ? args[emailIndex + 1]?.trim().toLowerCase() : "";
  if (!all && !email) {
    console.log("Cách dùng: yarn mfa:reset --email ten@asiafnb.com   hoặc   yarn mfa:reset --all");
    process.exitCode = 1;
    return;
  }

  await connectDatabase();
  const actor = { accountId: "system", name: "Lệnh trên máy chủ (mfa:reset)", email: "system@localhost" };

  if (all) {
    const linked = await AdminMfaModel.find({}).select("accountId").lean() as { accountId: string }[];
    await AdminMfaModel.deleteMany({});
    await AdminMfaChallengeModel.deleteMany({});
    for (const { accountId } of linked) {
      await auditLogService.record({ actor, action: "account.mfa_reset", entityType: "account", entityId: accountId, description: "Đặt lại xác thực 2 bước cho mọi tài khoản bằng lệnh trên máy chủ." });
    }
    console.log(`Đã đặt lại xác thực 2 bước cho ${linked.length} tài khoản. Mỗi người liên kết lại điện thoại ở lần đăng nhập tới.`);
    return;
  }

  const account = await AccountModel.findOne({ email }).select("+authVersion").lean() as { _id: unknown; name: string; email: string } | null;
  if (!account) {
    console.log(`Không tìm thấy tài khoản ${email}.`);
    process.exitCode = 1;
    return;
  }
  const id = String(account._id);
  const removed = await AdminMfaModel.deleteOne({ accountId: id });
  await AdminMfaChallengeModel.deleteMany({ accountId: id });
  // Signs out every device of this account, like a reset from the website.
  const updated = await AccountModel.findByIdAndUpdate(id, { $inc: { authVersion: 1 } }, { returnDocument: "after" }).select("+authVersion").lean() as { authVersion?: number } | null;
  await AuthSessionModel.deleteMany({ accountId: id, authVersion: { $lt: updated?.authVersion ?? 0 } });
  await auditLogService.record({ actor, action: "account.mfa_reset", entityType: "account", entityId: id, description: `Đặt lại xác thực 2 bước cho ${account.name} (${account.email}) bằng lệnh trên máy chủ.` });
  console.log(removed.deletedCount
    ? `Đã đặt lại xác thực 2 bước cho ${account.name} (${account.email}). Lần đăng nhập tới sẽ liên kết lại điện thoại.`
    : `${account.email} chưa liên kết điện thoại nào. Đã đăng xuất mọi thiết bị của tài khoản này.`);
}

main()
  .catch((error) => { console.error(error); process.exitCode = 1; })
  .finally(() => mongoose.disconnect());
