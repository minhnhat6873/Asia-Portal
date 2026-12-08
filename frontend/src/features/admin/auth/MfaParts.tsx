"use client";

import { QRCode } from "antd";
import { Check, Copy, Download } from "lucide-react";
import { useState } from "react";

/**
 * Pieces of two-step sign-in shared by the login screen (dark) and the account page
 * (light): the QR code to scan, and the one-time list of recovery codes.
 */
type Tone = "dark" | "light";

function useCopy() {
  const [copied, setCopied] = useState("");
  const copy = async (key: string, text: string) => {
    try { await navigator.clipboard.writeText(text); setCopied(key); window.setTimeout(() => setCopied(""), 1500); }
    catch { /* Clipboard blocked: the text stays visible to copy by hand. */ }
  };
  return { copied, copy };
}

/** The secret in groups of four, as people type it into the app by hand. */
const grouped = (secret: string) => secret.replace(/(.{4})/g, "$1 ").trim();

export function TotpQrBlock({ otpauthUrl, secret, accountLabel, tone }: { otpauthUrl: string; secret: string; accountLabel: string; tone: Tone }) {
  const { copied, copy } = useCopy();
  const muted = tone === "dark" ? "text-zinc-400" : "text-slate-500";
  const strong = tone === "dark" ? "text-zinc-100" : "text-slate-800";
  return (
    <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-start sm:gap-5">
      {/* White background and quiet zone: phone cameras read it in any theme. */}
      <div className="shrink-0 rounded-xl bg-white p-2.5 shadow-sm">
        <QRCode value={otpauthUrl} size={168} bordered={false} color="#0f172a" bgColor="#ffffff" errorLevel="M" />
      </div>
      <div className={`min-w-0 text-sm ${muted}`}>
        <p>Mở <strong className={strong}>Google Authenticator</strong> (hoặc Microsoft Authenticator), bấm <strong className={strong}>+</strong> rồi <strong className={strong}>Quét mã QR</strong>.</p>
        <p className="mt-2">Trong ứng dụng sẽ hiện <strong className={strong}>Asia Portal ({accountLabel})</strong>.</p>
        <p className="mt-3 text-xs">Không quét được? Chọn &quot;Nhập khóa thiết lập&quot; và nhập khóa:</p>
        <div className="mt-1 flex items-center gap-2">
          <code className={`break-all rounded-lg px-2 py-1 font-mono text-xs tracking-wider ${tone === "dark" ? "bg-white/[0.06] text-zinc-100" : "bg-slate-100 text-slate-800"}`}>{grouped(secret)}</code>
          <button type="button" onClick={() => void copy("secret", secret)} aria-label="Sao chép khóa" className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg ${tone === "dark" ? "text-zinc-300 hover:bg-white/10" : "text-slate-500 hover:bg-slate-100"}`}>
            {copied === "secret" ? <Check aria-hidden="true" size={15} /> : <Copy aria-hidden="true" size={15} />}
          </button>
        </div>
      </div>
    </div>
  );
}

export function RecoveryCodesList({ codes, accountLabel, tone }: { codes: string[]; accountLabel: string; tone: Tone }) {
  const { copied, copy } = useCopy();
  const text = `Mã khôi phục Asia Portal (${accountLabel})\nMỗi mã chỉ dùng được một lần.\n\n${codes.join("\n")}\n`;
  const download = () => {
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
    const link = Object.assign(document.createElement("a"), { href: url, download: "ma-khoi-phuc-asia-portal.txt" });
    link.click();
    URL.revokeObjectURL(url);
  };
  const button = tone === "dark"
    ? "border-white/15 text-zinc-200 hover:bg-white/10"
    : "border-slate-200 text-slate-700 hover:bg-slate-50";
  return (
    <div>
      <ul className={`grid grid-cols-2 gap-2 rounded-xl p-3 font-mono text-sm tracking-wider ${tone === "dark" ? "bg-white/[0.04] text-zinc-100 ring-1 ring-white/10" : "bg-slate-50 text-slate-800 ring-1 ring-slate-200"}`}>
        {codes.map((code) => <li key={code} className="text-center">{code}</li>)}
      </ul>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={() => void copy("codes", codes.join("\n"))} className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold ${button}`}>
          {copied === "codes" ? <Check aria-hidden="true" size={14} /> : <Copy aria-hidden="true" size={14} />}{copied === "codes" ? "Đã sao chép" : "Sao chép"}
        </button>
        <button type="button" onClick={download} className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold ${button}`}>
          <Download aria-hidden="true" size={14} />Tải file .txt
        </button>
      </div>
    </div>
  );
}
