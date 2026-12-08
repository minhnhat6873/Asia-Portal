"use client";

import { useEffect, useState } from "react";
import { History, ShieldAlert, ShieldCheck } from "lucide-react";

import ConfirmDialog from "@/components/ui/ConfirmDialog";
import { ApiError } from "@/services/api";
import { getAccountMfa, resetAccountMfa, type AccountMfaOverview } from "@/services/access-control.service";
import type { User } from "../types";

const ACTION_LABELS: Record<string, string> = {
  "account.mfa_enabled": "Liên kết điện thoại",
  "account.mfa_changed": "Đổi điện thoại",
  "account.mfa_recovery_used": "Đăng nhập bằng mã khôi phục",
  "account.mfa_recovery_regenerated": "Tạo lại mã khôi phục",
  "account.mfa_reset": "Đặt lại xác thực 2 bước",
  "account.mfa_failures": "Nhập sai mã nhiều lần",
};
const ACTION_TONES: Record<string, string> = {
  "account.mfa_reset": "bg-rose-50 text-rose-700 ring-rose-200",
  "account.mfa_failures": "bg-rose-50 text-rose-700 ring-rose-200",
  "account.mfa_recovery_used": "bg-amber-50 text-amber-800 ring-amber-200",
};
const formatTime = (value: string | null) => value
  ? new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(value))
  : "—";

/**
 * Tab "Xác thực 2 bước" of another account (Admin gốc only): whether a phone is linked,
 * the reset button (lost phone and recovery codes), and the history: who linked, changed
 * phone, used a recovery code, or reset it, and when.
 */
export function AccountMfaPanel({ user, onDone }: { user: User; onDone: () => Promise<void> }) {
  const [data, setData] = useState<AccountMfaOverview | null>(null);
  const [loadError, setLoadError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    getAccountMfa(user.id, controller.signal)
      .then((value) => { setData(value); setLoadError(""); })
      .catch((reason) => { if (!controller.signal.aborted) setLoadError(reason instanceof Error ? reason.message : "Không tải được xác thực 2 bước."); });
    return () => controller.abort();
  }, [user.id, reloadKey]);

  const reset = async () => {
    setConfirming(false);
    setBusy(true);
    setMessage(null);
    try {
      await resetAccountMfa(user.id);
      setMessage({ tone: "ok", text: "Đã đặt lại. Người này đã bị đăng xuất khỏi mọi thiết bị và sẽ liên kết điện thoại mới ở lần đăng nhập tới." });
      setReloadKey((value) => value + 1);
      await onDone();
    } catch (reason) {
      setMessage({ tone: "error", text: reason instanceof ApiError ? reason.message : "Không thể kết nối tới máy chủ." });
    } finally {
      setBusy(false);
    }
  };

  if (loadError) return <p role="alert" className="text-sm text-rose-600">{loadError}</p>;
  if (!data) return <p role="status" className="text-sm text-slate-500">Đang tải…</p>;
  const { status, history } = data;

  return (
    <div className="space-y-5">
      <ConfirmDialog
        open={confirming}
        title={`Đặt lại xác thực 2 bước cho ${user.name}?`}
        description="Chỉ làm khi đã xác minh đúng người (gọi điện hoặc gặp trực tiếp): kẻ gian cũng có thể nhắn “tôi mất điện thoại”. Liên kết điện thoại cũ và mã khôi phục bị xóa, người này bị đăng xuất khỏi mọi thiết bị. Lần đăng nhập trang quản trị tới phải quét mã QR liên kết điện thoại mới. Việc này được ghi vào lịch sử bên dưới."
        cancelLabel="Giữ nguyên"
        confirmLabel="Đặt lại"
        onCancel={() => setConfirming(false)}
        onConfirm={() => void reset()}
      />

      <div className="space-y-3 rounded-xl border border-slate-200 p-4">
        <div className="flex gap-3">
          {status.enabled
            ? <ShieldCheck aria-hidden="true" size={25} className="shrink-0 text-emerald-700" />
            : <ShieldAlert aria-hidden="true" size={25} className="shrink-0 text-amber-600" />}
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-900">Xác thực 2 bước</h3>
            {status.enabled ? <>
              <p className="mt-1 text-xs leading-5 text-slate-500">Đã liên kết với <strong className="text-slate-700">{status.deviceName || "điện thoại không đặt tên"}</strong>, ngày {formatTime(status.linkedAt)}. Còn {status.recoveryCodesLeft}/10 mã khôi phục chưa dùng.</p>
              <p className="mt-1 text-xs leading-5 text-slate-500">Chỉ đặt lại khi người này mất cả điện thoại lẫn mã khôi phục.</p>
            </> : <p className="mt-1 text-xs leading-5 text-slate-500">Chưa liên kết điện thoại. Người này sẽ được yêu cầu liên kết ở lần đăng nhập trang quản trị tới.</p>}
          </div>
        </div>
        {status.enabled && (
          <button type="button" disabled={busy} onClick={() => setConfirming(true)} className="min-h-10 rounded-xl border border-rose-200 bg-rose-50 px-4 text-sm font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50">
            {busy ? "Đang đặt lại…" : "Đặt lại xác thực 2 bước"}
          </button>
        )}
        {message && <p role={message.tone === "error" ? "alert" : "status"} className={`text-sm ${message.tone === "error" ? "text-rose-600" : "text-emerald-700"}`}>{message.text}</p>}
      </div>

      <section aria-labelledby="mfa-history-title">
        <h3 id="mfa-history-title" className="mb-2 flex items-center gap-2 text-sm font-bold text-slate-900"><History aria-hidden="true" size={16} className="text-slate-500" />Lịch sử</h3>
        {!history.length ? <p className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-sm text-slate-500">Chưa có hoạt động nào.</p> : (
          <ol className="divide-y divide-slate-100 rounded-xl border border-slate-200">
            {history.map((entry) => (
              <li key={entry.id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 px-4 py-3 text-sm">
                <div className="min-w-0">
                  <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${ACTION_TONES[entry.action] ?? "bg-emerald-50 text-emerald-700 ring-emerald-200"}`}>{ACTION_LABELS[entry.action] ?? entry.action}</span>
                  {entry.deviceName && <span className="ml-2 text-xs text-slate-500">{entry.deviceName}</span>}
                  {entry.action === "account.mfa_failures" && <p className="mt-1 text-xs text-rose-700">{entry.description}</p>}
                  {entry.action !== "account.mfa_failures" && <p className="mt-1 text-xs text-slate-500">Người thực hiện: <strong className="text-slate-700">{entry.by.name}</strong>{entry.by.email && !entry.by.email.endsWith("@localhost") ? ` (${entry.by.email})` : ""}</p>}
                </div>
                <time className="shrink-0 text-xs font-medium text-slate-600">{formatTime(entry.at)}</time>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}
