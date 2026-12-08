"use client";

import { useState } from "react";
import { ArrowLeft, ArrowRight, KeyRound, ShieldCheck, Smartphone } from "lucide-react";

import { ApiError } from "@/services/api";
import { showToast } from "@/features/admin/auth/notify";
import { ButtonSpinner, CARD, cardAccent, ERROR_TEXT, EYEBROW, FloatingField, LABEL, LINK, PRIMARY_BTN, SUBTITLE, TITLE } from "@/features/admin/auth/AuthElements";
import { RecoveryCodesList, TotpQrBlock } from "@/features/admin/auth/MfaParts";
import { verifyAdminMfa, type AdminMfaChallenge, type AuthenticatedAdmin } from "./auth.service";

/**
 * Sign-in step 2 of the admin portal. First time: scan the QR code, name the phone, type
 * the code, then keep the recovery codes. Later: the 6-digit code (or a recovery code).
 */
export default function MfaStep({ challenge, onBack, onSignedIn }: {
  challenge: AdminMfaChallenge;
  onBack: () => void;
  onSignedIn: (admin: AuthenticatedAdmin) => void;
}) {
  const setup = challenge.setupRequired ? challenge.setup : undefined;
  const [code, setCode] = useState("");
  const [deviceName, setDeviceName] = useState("");
  const [useRecovery, setUseRecovery] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  // After linking: the recovery codes, shown once before entering the portal.
  const [saved, setSaved] = useState<{ admin: AuthenticatedAdmin; codes: string[] } | null>(null);
  const [kept, setKept] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const typed = code.trim();
    if (!typed) { setError(useRecovery ? "Vui lòng nhập mã khôi phục." : "Vui lòng nhập mã 6 số trong ứng dụng."); return; }
    setBusy(true);
    try {
      const result = await verifyAdminMfa(challenge.challengeToken, typed, setup ? deviceName.trim() : undefined);
      if (result.recoveryCodes?.length) { setSaved({ admin: result.admin, codes: result.recoveryCodes }); return; }
      if (result.usedRecoveryCode) {
        showToast("Bạn vừa dùng mã khôi phục", `Còn ${result.recoveryCodesLeft ?? 0} mã. Nếu mất điện thoại, vào Thông tin tài khoản → Xác thực 2 bước để liên kết điện thoại mới.`, "info");
      }
      onSignedIn(result.admin);
    } catch (reason) {
      const message = reason instanceof ApiError ? reason.message : "Không thể kết nối tới máy chủ";
      // Expired (401), too many wrong codes: wait (429) or locked (403). Back to the password.
      if (reason instanceof ApiError && [401, 403, 429].includes(reason.status)) {
        showToast(reason.status === 401 ? "Cần đăng nhập lại" : reason.status === 403 ? "Tài khoản đã bị khóa" : "Tạm thời không nhập được mã", message, "error");
        onBack();
        return;
      }
      setError(message);
      setCode("");
    } finally {
      setBusy(false);
    }
  };

  if (saved) {
    return (
      <div className="mx-auto w-full max-w-lg animate-auth-in">
        <div className={CARD}>
          <div className={cardAccent()} />
          <div className="mb-5 text-center">
            <div className={EYEBROW}><KeyRound className="h-3.5 w-3.5" /><span>Bước cuối</span></div>
            <h1 className={TITLE}>Lưu mã khôi phục</h1>
            <p className={SUBTITLE}>Mất điện thoại thì dùng một mã dưới đây để đăng nhập. Mỗi mã dùng được <strong className="text-zinc-200">một lần</strong>. Mã chỉ hiện <strong className="text-zinc-200">lần này</strong>: hãy in ra hoặc cất ở nơi an toàn, tách khỏi điện thoại.</p>
          </div>
          <RecoveryCodesList codes={saved.codes} accountLabel={saved.admin.email} tone="dark" />
          <label className="mt-5 flex cursor-pointer items-start gap-2 text-sm text-zinc-300">
            <input type="checkbox" checked={kept} onChange={(event) => setKept(event.target.checked)} className="mt-0.5 h-4 w-4 accent-[#f5c800]" />
            Tôi đã lưu các mã khôi phục ở nơi an toàn.
          </label>
          <button type="button" disabled={!kept} onClick={() => onSignedIn(saved.admin)} className={`${PRIMARY_BTN} mt-5`}>
            <span>Vào trang quản trị</span><ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={`mx-auto w-full animate-auth-in ${setup ? "max-w-xl" : "max-w-lg"}`}>
      <div className={CARD}>
        <div className={cardAccent()} />
        <div className="mb-6 text-center">
          <div className={EYEBROW}><ShieldCheck className="h-3.5 w-3.5" /><span>Xác thực 2 bước</span></div>
          <h1 className={TITLE}>{setup ? "Liên kết điện thoại" : "Nhập mã xác thực"}</h1>
          <p className={SUBTITLE}>{setup
            ? "Trang quản trị cần thêm mã từ điện thoại mỗi lần đăng nhập. Chỉ cần liên kết một lần."
            : useRecovery ? "Nhập một mã khôi phục bạn đã lưu (dạng ABCD-EFGH)." : "Mở ứng dụng Authenticator trên điện thoại và nhập mã 6 số của Asia Portal."}</p>
        </div>

        {setup && (
          <div className="mb-6">
            <TotpQrBlock otpauthUrl={setup.otpauthUrl} secret={setup.secret} accountLabel={setup.accountLabel} tone="dark" />
          </div>
        )}

        <form onSubmit={submit} className="space-y-4" noValidate>
          {setup && (
            <div>
              <label htmlFor="mfa-device" className={LABEL}>Tên điện thoại (để sau này dễ nhận ra)</label>
              <FloatingField id="mfa-device" value={deviceName} onChange={setDeviceName} label="Tên điện thoại" placeholder="Ví dụ: iPhone 15 của Nhật" icon={<Smartphone className="h-4 w-4" />} maxLength={60} autoComplete="off" />
            </div>
          )}
          <div>
            <label htmlFor="mfa-code" className={LABEL}>{useRecovery ? "Mã khôi phục" : setup ? "Mã 6 số đang hiện trong ứng dụng" : "Mã 6 số"}</label>
            <FloatingField
              id="mfa-code"
              value={code}
              onChange={(value) => { setCode(useRecovery ? value.toUpperCase() : value.replace(/\D/g, "").slice(0, 6)); if (error) setError(""); }}
              label={useRecovery ? "Mã khôi phục" : "Mã xác thực"}
              placeholder={useRecovery ? "ABCD-EFGH" : "123456"}
              icon={<KeyRound className="h-4 w-4" />}
              invalid={Boolean(error)}
              autoComplete="one-time-code"
              inputMode={useRecovery ? "text" : "numeric"}
              maxLength={useRecovery ? 12 : 6}
            />
            {error && <p role="alert" className={ERROR_TEXT}>{error}</p>}
          </div>

          <button type="submit" disabled={busy} className={`${PRIMARY_BTN} mt-2`}>
            {busy ? <ButtonSpinner /> : <><span>{setup ? "Xác nhận liên kết" : "Xác nhận"}</span><ArrowRight className="h-4 w-4" /></>}
          </button>
        </form>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <button type="button" onClick={onBack} className="inline-flex items-center gap-1 font-medium text-zinc-400 hover:text-zinc-200"><ArrowLeft className="h-3.5 w-3.5" />Quay lại</button>
          {!setup && (
            <button type="button" onClick={() => { setUseRecovery(!useRecovery); setCode(""); setError(""); }} className={LINK}>
              {useRecovery ? "Dùng mã trong ứng dụng" : "Không có điện thoại? Dùng mã khôi phục"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
