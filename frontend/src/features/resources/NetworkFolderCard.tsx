"use client";

import { useRef, useState } from "react";
import { BookOpen, Copy, FolderOpen, X } from "lucide-react";
import { NETWORK_FOLDER } from "@/config/networkFolder";
import type { ResourceItem } from "./resourceData";
import { STRETCH } from "./stretch";

type NetworkFolderCardItem = Pick<ResourceItem, "title" | "desc" | "chipTone" | "linkTone" | "linkText">;

export function NetworkFolderCard({ item }: { item: NetworkFolderCardItem }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const pathRef = useRef<HTMLInputElement>(null);
  const [copyMessage, setCopyMessage] = useState("");

  const copyPath = async () => {
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(NETWORK_FOLDER.path);
      setCopyMessage("Đã sao chép. Nhấn Windows + R, dán đường dẫn rồi nhấn Enter.");
    } catch {
      // Plain-HTTP intranet pages may not get the Clipboard API: select the text for Ctrl + C.
      pathRef.current?.focus();
      pathRef.current?.select();
      setCopyMessage("Đường dẫn đã được chọn. Nhấn Ctrl + C để sao chép.");
    }
  };

  return <>
    <article className="group relative flex flex-col justify-between rounded-2xl border border-slate-100 bg-white p-6 shadow-lg shadow-slate-100 transition-all hover:border-[#bbf7d0] hover:shadow-xl">
      <div>
        <div className={`mb-4 flex h-12 w-12 items-center justify-center rounded-xl transition-transform group-hover:scale-110 ${item.chipTone}`}><BookOpen aria-hidden="true" size={22} /></div>
        <h3 className="mb-1 text-base font-bold text-slate-900 group-hover:text-[#15803d]">{item.title}</h3>
        <p className="text-xs leading-relaxed text-slate-500">{item.desc}</p>
      </div>
      <div className="mt-4">
        <button type="button" aria-haspopup="dialog" onClick={() => { setCopyMessage(""); dialogRef.current?.showModal(); }} className={`${STRETCH} inline-flex min-h-10 items-center gap-2 rounded-lg text-xs font-semibold outline-offset-4 focus-visible:outline-2 focus-visible:outline-emerald-600 ${item.linkTone}`}>
          <span>{item.linkText}</span><FolderOpen aria-hidden="true" size={15} />
        </button>
      </div>
    </article>

    <dialog
      ref={dialogRef}
      aria-labelledby="network-folder-title"
      aria-describedby="network-folder-description"
      onClick={(event) => { if (event.target === event.currentTarget) dialogRef.current?.close(); }}
      className="fixed inset-0 m-auto w-[92vw] max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white p-0 text-slate-800 shadow-xl backdrop:bg-slate-900/50"
    >
      {/* The scroll area sits inside the rounded box, with a thin grey bar instead of the page's green one. */}
      <div className="max-h-[90dvh] overflow-y-auto p-5 [scrollbar-color:#cbd5e1_transparent] [scrollbar-width:thin] sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <h2 id="network-folder-title" className="text-lg font-bold">Mở thư mục tài liệu công ty</h2>
          <button type="button" autoFocus aria-label="Đóng hướng dẫn" onClick={() => dialogRef.current?.close()} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"><X aria-hidden="true" size={20} /></button>
        </div>
        <p id="network-folder-description" className="mt-2 text-sm leading-6 text-slate-600">Dành cho máy Windows kết nối mạng công ty hoặc VPN và có quyền truy cập thư mục chung.</p>

        <label htmlFor="company-network-folder-path" className="mt-5 block text-sm font-semibold">Đường dẫn thư mục</label>
        <input ref={pathRef} id="company-network-folder-path" readOnly value={NETWORK_FOLDER.path} onFocus={(event) => event.currentTarget.select()} className="mt-2 w-full rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-700 focus:border-emerald-600 focus:outline-none" />
        <button type="button" onClick={() => void copyPath()} className="mt-2 inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-200 px-3 text-sm font-semibold text-emerald-700 hover:bg-emerald-50"><Copy aria-hidden="true" size={14} />Sao chép đường dẫn</button>
        {copyMessage && <p role="status" className="mt-2 text-xs leading-5 text-emerald-700">{copyMessage}</p>}

        <h3 className="mt-5 text-sm font-semibold">Cách mở</h3>
        <ol className="mt-2 list-decimal space-y-2 pl-5 text-sm leading-6">
          <li>Bấm <strong>Sao chép đường dẫn</strong> ở trên.</li>
          <li>Nhấn <strong>Windows + R</strong> (hoặc mở File Explorer và bấm vào thanh địa chỉ).</li>
          <li>Dán đường dẫn bằng <strong>Ctrl + V</strong> rồi nhấn <strong>Enter</strong>.</li>
        </ol>
        <p className="mt-4 text-xs leading-5 text-slate-500">Nếu Windows báo không có quyền hoặc không tìm thấy thư mục, hãy kiểm tra kết nối mạng công ty/VPN hoặc liên hệ IT.</p>
      </div>
    </dialog>
  </>;
}
