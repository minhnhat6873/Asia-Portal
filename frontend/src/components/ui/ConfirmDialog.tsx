"use client";

import { useEffect, useRef, useState } from "react";

/** Accents and case do not matter: "xoa", "XÓA" and "Xóa" all match "XÓA". */
const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/gi, "d").trim().toUpperCase();

/**
 * Small yes/no question in a native modal dialog (Esc or the first button keeps things as they are).
 * confirmText: for actions that cannot be undone, the confirm button only works once this word is typed.
 */
export default function ConfirmDialog({ open, title, description, cancelLabel, confirmLabel, tone = "danger", confirmText, onCancel, onConfirm }: {
  open: boolean;
  title: string;
  description: string;
  cancelLabel: string;
  confirmLabel: string;
  tone?: "danger" | "primary";
  confirmText?: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [typed, setTyped] = useState("");
  const [wasOpen, setWasOpen] = useState(open);
  // Starts empty every time the dialog opens.
  if (open !== wasOpen) { setWasOpen(open); if (open) setTyped(""); }
  const typedOk = !confirmText || plain(typed) === plain(confirmText);
  useEffect(() => {
    const element = dialog.current;
    if (open && !element?.open) element?.showModal();
    else if (!open && element?.open) element.close();
  }, [open]);

  return <dialog ref={dialog} aria-labelledby="confirm-dialog-title" aria-describedby="confirm-dialog-description" onCancel={(event) => { event.preventDefault(); onCancel(); }} className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-slate-800 shadow-2xl backdrop:bg-slate-950/50 backdrop:backdrop-blur-sm">
    <h2 id="confirm-dialog-title" className="text-lg font-bold text-slate-900">{title}</h2>
    <p id="confirm-dialog-description" className="mt-2 text-sm leading-6 text-slate-600">{description}</p>
    {confirmText && <label className="mt-4 block text-sm font-semibold text-slate-700">Gõ <strong className="text-rose-700">{confirmText}</strong> để xác nhận
      <input value={typed} onChange={(event) => setTyped(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && typedOk) { event.preventDefault(); onConfirm(); } }} autoComplete="off" spellCheck={false} className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 outline-none focus:border-rose-400 focus:ring-2 focus:ring-rose-200" />
    </label>}
    <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-end">
      <button type="button" autoFocus onClick={onCancel} className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">{cancelLabel}</button>
      <button type="button" disabled={!typedOk} onClick={onConfirm} className={`rounded-xl px-4 py-2.5 text-sm font-bold disabled:cursor-not-allowed disabled:opacity-50 ${tone === "danger" ? "border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100" : "bg-emerald-600 text-white hover:bg-emerald-700"}`}>{confirmLabel}</button>
    </div>
  </dialog>;
}
