"use client";

import { useEffect, useState, type FormEvent } from "react";
import { AlertCircle, CheckCircle2, KeyRound, ShieldCheck, Smartphone } from "lucide-react";

import { ApiError } from "@/services/api";
import { RecoveryCodesList, TotpQrBlock } from "@/features/admin/auth/MfaParts";
import {
  confirmAdminMfaPhoneChange,
  getAdminMfaStatus,
  regenerateAdminMfaRecoveryCodes,
  startAdminMfaPhoneChange,
  type AdminMfaSetup,
  type AdminMfaStatus,
} from "@/features/admin/login/auth.service";

const INPUT = "mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20";
const PRIMARY = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50";
const SECONDARY = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50";
const formatDate = (value: string | null) => value ? new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(value)) : "";

type Mode = "idle" | "change-check" | "change-scan" | "codes-check" | "codes-show";

/**
 * "Xác thực 2 bước" in the admin account page: which phone is linked, change phone, new
 * recovery codes. Each change asks again for the password and a current code.
 */
export function TwoStepPanel({ accountLabel }: { accountLabel: string }) {
  const [status, setStatus] = useState<AdminMfaStatus | null>(null);
  const [loadError, setLoadError] = useState("");
  const [mode, setMode] = useState<Mode>("idle");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [deviceName, setDeviceName] = useState("");
  const [setup, setSetup] = useState<AdminMfaSetup | null>(null);
  const [codes, setCodes] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    getAdminMfaStatus(controller.signal).then(setStatus).catch((reason) => { if (!controller.signal.aborted) setLoadError(reason instanceof Error ? reason.message : "Không tải được trạng thái."); });
    return () => controller.abort();
  }, []);

  const reset = (next: Mode = "idle") => { setMode(next); setPassword(""); setCode(""); setDeviceName(""); setSetup(null); setError(""); if (next !== "idle") setSuccess(""); };
  const run = async (work: () => Promise<void>) => {
    setBusy(true); setError("");
    try { await work(); } catch (reason) { setError(reason instanceof ApiError ? reason.message : "Không thể kết nối tới máy chủ."); setCode(""); } finally { setBusy(false); }
  };

  const checkOwner = (event: FormEvent) => {
    event.preventDefault();
    if (!password || !code.trim()) { setError("Vui lòng nhập mật khẩu và mã xác thực."); return; }
    void run(async () => {
      if (mode === "change-check") {
        setSetup(await startAdminMfaPhoneChange(password, code.trim()));
        setPassword(""); setCode(""); setMode("change-scan");
      } else {
        const result = await regenerateAdminMfaRecoveryCodes(password, code.trim());
        setCodes(result.recoveryCodes); setPassword(""); setCode(""); setMode("codes-show");
        setStatus((current) => current && { ...current, recoveryCodesLeft: result.recoveryCodes.length });
      }
    });
  };

  const confirmNewPhone = (event: FormEvent) => {
    event.preventDefault();
    if (!/^\d{6}$/.test(code.trim())) { setError("Nhập mã 6 số đang hiện trên điện thoại mới."); return; }
    void run(async () => {
      setStatus(await confirmAdminMfaPhoneChange(code.trim(), deviceName.trim()));
      reset();
      setSuccess("Đã liên kết điện thoại mới. Điện thoại cũ không dùng được nữa; có thể xóa mục Asia Portal trên máy cũ.");
    });
  };

  if (loadError) return <p role="alert" className="text-sm text-rose-600">{loadError}</p>;
  if (!status) return <p role="status" className="text-sm text-slate-500">Đang tải…</p>;

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
        <ShieldCheck aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
        <div className="min-w-0 text-sm text-emerald-900">
          <p className="font-bold">Xác thực 2 bước đang bật</p>
          <p className="mt-1">Đã liên kết với: <strong>{status.deviceName || "điện thoại không đặt tên"}</strong>{status.linkedAt ? `, ngày ${formatDate(status.linkedAt)}` : ""}.</p>
          <p className="mt-1">Còn <strong>{status.recoveryCodesLeft}</strong> / 10 mã khôi phục chưa dùng.{status.recoveryCodesLeft <= 3 ? " Nên tạo bộ mã mới." : ""}</p>
        </div>
      </div>

      {success && <p role="status" className="flex items-start gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800"><CheckCircle2 aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />{success}</p>}

      {mode === "idle" && (
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => reset("change-check")} className={SECONDARY}><Smartphone aria-hidden="true" size={16} />Đổi điện thoại</button>
          <button type="button" onClick={() => reset("codes-check")} className={SECONDARY}><KeyRound aria-hidden="true" size={16} />Tạo lại mã khôi phục</button>
        </div>
      )}

      {(mode === "change-check" || mode === "codes-check") && (
        <form onSubmit={checkOwner} className="space-y-3 rounded-2xl border border-slate-200 p-4" noValidate>
          <p className="text-sm font-bold text-slate-900">{mode === "change-check" ? "Đổi điện thoại: xác nhận là bạn" : "Tạo lại mã khôi phục: xác nhận là bạn"}</p>
          <p className="text-xs text-slate-500">{mode === "change-check"
            ? "Nhập mật khẩu và mã 6 số từ điện thoại đang dùng. Mất điện thoại cũ thì nhập một mã khôi phục thay cho mã 6 số."
            : "Bộ mã mới thay toàn bộ mã cũ. Nhập mật khẩu và mã 6 số (hoặc một mã khôi phục)."}</p>
          <label className="block text-sm font-semibold text-slate-700">Mật khẩu<input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} className={INPUT} /></label>
          <label className="block text-sm font-semibold text-slate-700">Mã 6 số hoặc mã khôi phục<input autoComplete="one-time-code" value={code} maxLength={12} onChange={(event) => setCode(event.target.value.toUpperCase())} placeholder="123456 hoặc ABCD-EFGH" className={INPUT} /></label>
          {error && <p role="alert" className="flex items-start gap-2 text-sm text-rose-600"><AlertCircle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />{error}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={busy} className={PRIMARY}>{busy ? "Đang kiểm tra…" : "Tiếp tục"}</button>
            <button type="button" disabled={busy} onClick={() => reset()} className={SECONDARY}>Hủy</button>
          </div>
        </form>
      )}

      {mode === "change-scan" && setup && (
        <form onSubmit={confirmNewPhone} className="space-y-4 rounded-2xl border border-slate-200 p-4" noValidate>
          <p className="text-sm font-bold text-slate-900">Quét mã bằng điện thoại mới</p>
          <TotpQrBlock otpauthUrl={setup.otpauthUrl} secret={setup.secret} accountLabel={setup.accountLabel} tone="light" />
          <label className="block text-sm font-semibold text-slate-700">Tên điện thoại mới<input value={deviceName} maxLength={60} onChange={(event) => setDeviceName(event.target.value)} placeholder="Ví dụ: Samsung S24 của Nhật" className={INPUT} /></label>
          <label className="block text-sm font-semibold text-slate-700">Mã 6 số trên điện thoại mới<input inputMode="numeric" autoComplete="one-time-code" value={code} maxLength={6} onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))} placeholder="123456" className={INPUT} /></label>
          <p className="text-xs text-slate-500">Điện thoại cũ vẫn dùng được cho đến khi bạn xác nhận ở đây. Hủy giữa chừng thì không có gì thay đổi.</p>
          {error && <p role="alert" className="flex items-start gap-2 text-sm text-rose-600"><AlertCircle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />{error}</p>}
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={busy} className={PRIMARY}>{busy ? "Đang xác nhận…" : "Xác nhận điện thoại mới"}</button>
            <button type="button" disabled={busy} onClick={() => reset()} className={SECONDARY}>Hủy</button>
          </div>
        </form>
      )}

      {mode === "codes-show" && (
        <div className="space-y-3 rounded-2xl border border-amber-200 bg-amber-50/40 p-4">
          <p className="text-sm font-bold text-slate-900">Bộ mã khôi phục mới</p>
          <p className="text-xs text-slate-600">Mã chỉ hiện lần này. Các mã cũ đã hết hiệu lực. Hãy in ra hoặc cất ở nơi an toàn, tách khỏi điện thoại.</p>
          <RecoveryCodesList codes={codes} accountLabel={accountLabel} tone="light" />
          <button type="button" onClick={() => { setCodes([]); reset(); setSuccess("Đã lưu bộ mã khôi phục mới."); }} className={PRIMARY}>Tôi đã lưu xong</button>
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-xs leading-5 text-slate-600">
        <p className="font-semibold text-slate-700">Mất cả điện thoại lẫn mã khôi phục?</p>
        <p>Báo một Admin gốc. Sau khi xác minh đúng người, Admin gốc vào Phân quyền quản lý → Tài khoản và bấm &quot;Đặt lại xác thực 2 bước&quot; cho bạn. Lần đăng nhập tới bạn liên kết lại điện thoại mới.</p>
      </div>
    </div>
  );
}
