"use client";

import { useEffect, useRef } from "react";
import { AlertTriangleIcon } from "@/components/Icons";
import { cn } from "@/lib/utils";

/** 轻量确认弹窗（role=dialog）。Esc 或点遮罩取消。 */
export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "确认",
  cancelLabel = "取消",
  tone = "danger",
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title?: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "danger" | "primary";
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const confirmRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    confirmRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:items-center sm:p-4"
      onClick={onCancel}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title || message}
        className="max-h-full w-full max-w-sm overflow-y-auto rounded-xl border border-[var(--border)] bg-white p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-3">
          {tone === "danger" && (
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-rose-50 text-rose-600">
              <AlertTriangleIcon size={16} />
            </span>
          )}
          <div className="min-w-0 flex-1">
            {title && <h2 className="text-base font-semibold text-slate-900">{title}</h2>}
            <p className={cn("text-sm leading-relaxed text-slate-600", title && "mt-1")}>{message}</p>
          </div>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-2 sm:flex sm:justify-end">
          <button
            type="button"
            className="ui-btn ui-btn-secondary h-10"
            onClick={onCancel}
          >
            {cancelLabel}
          </button>
          <button
            ref={confirmRef}
            type="button"
            className={cn(
              "ui-btn h-10 text-white",
              tone === "danger" ? "bg-rose-600 hover:bg-rose-700" : "ui-btn-primary",
            )}
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
