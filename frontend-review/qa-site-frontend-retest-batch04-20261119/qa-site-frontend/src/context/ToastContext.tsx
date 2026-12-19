"use client";

import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { CheckCircleIcon, AlertTriangleIcon, XIcon } from "@/components/Icons";
import { cn } from "@/lib/utils";

type ToastKind = "success" | "error" | "info";

interface ToastItem {
  id: number;
  kind: ToastKind;
  message: string;
}

interface ToastContextValue {
  toast: (message: string, kind?: ToastKind) => void;
  success: (message: string) => void;
  error: (message: string) => void;
  info: (message: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

let nextToastId = 1;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: number) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const toast = useCallback(
    (message: string, kind: ToastKind = "info") => {
      const id = nextToastId++;
      setItems((prev) => [...prev.slice(-2), { id, kind, message }]);
      setTimeout(() => dismiss(id), 3200);
    },
    [dismiss],
  );

  const success = useCallback((message: string) => toast(message, "success"), [toast]);
  const error = useCallback((message: string) => toast(message, "error"), [toast]);
  const info = useCallback((message: string) => toast(message, "info"), [toast]);

  return (
    <ToastContext.Provider value={{ toast, success, error, info }}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-20 z-50 flex flex-col items-center gap-2 px-4 md:bottom-6 md:items-end md:px-6"
      >
        {items.map((item) => (
          <div
            key={item.id}
            role="status"
            className={cn(
              "pointer-events-auto flex max-w-md items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm shadow-lg backdrop-blur-md transition-all",
              item.kind === "success" && "border-emerald-200/90 bg-emerald-50/95 text-emerald-900",
              item.kind === "error" && "border-rose-200/90 bg-rose-50/95 text-rose-900",
              item.kind === "info" && "border-slate-200/90 bg-white/95 text-slate-800",
            )}
          >
            {item.kind === "success" && <CheckCircleIcon size={16} className="shrink-0 text-emerald-600" />}
            {item.kind === "error" && <AlertTriangleIcon size={16} className="shrink-0 text-rose-600" />}
            <span className="min-w-0 break-words leading-snug">{item.message}</span>
            <button
              type="button"
              onClick={() => dismiss(item.id)}
              aria-label="关闭提示"
              className="ml-1 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-current/60 hover:bg-black/5 hover:text-current"
            >
              <XIcon size={14} />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used within ToastProvider");
  return ctx;
}
