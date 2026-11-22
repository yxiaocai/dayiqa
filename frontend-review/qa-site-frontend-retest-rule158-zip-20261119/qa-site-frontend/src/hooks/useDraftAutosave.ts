"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { clearDraft, loadDraft, saveDraft, type EditorDraft } from "@/lib/drafts";

const DEBOUNCE_MS = 3000;

export function useDraftAutosave(
  userId: string | undefined,
  scope: string,
  value: { title?: string; body: string; courseId?: string; classId?: string | null },
) {
  const [pending, setPending] = useState<EditorDraft | null>(null);
  const pendingRef = useRef<EditorDraft | null>(null);
  const valueRef = useRef(value);
  // 只在拿到登录用户后读一次本机草稿（读 localStorage，属于外部系统；在渲染中按条件调整 state，不用 effect 同步 setState）
  const [loaded, setLoaded] = useState(false);
  if (userId && !loaded) {
    setLoaded(true);
    const draft = loadDraft(userId, scope);
    if (draft && (draft.body || draft.title)) setPending(draft);
  }

  // ref 只在 effect 里同步（渲染期间不写 ref）；声明在其它 effect 之前，保证同一次提交里它们读到最新值
  useEffect(() => {
    valueRef.current = value;
    pendingRef.current = pending;
  });

  useEffect(() => {
    if (!userId) return;
    const timer = window.setTimeout(() => {
      if (pendingRef.current) return;
      const v = valueRef.current;
      if (!v.body && !v.title) return;
      saveDraft(userId, scope, v);
    }, DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [userId, scope, value.title, value.body, value.courseId, value.classId]);

  useEffect(() => {
    if (!userId) return;
    const persist = () => {
      if (pendingRef.current) return;
      const v = valueRef.current;
      if (!v.body && !v.title) return;
      saveDraft(userId, scope, v);
    };
    const onHide = () => {
      if (document.visibilityState === "hidden") persist();
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", persist);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", persist);
    };
  }, [userId, scope]);

  const restore = useCallback(() => pending, [pending]);

  return {
    pending,
    acceptPending: () => {
      const d = pending;
      setPending(null);
      pendingRef.current = null;
      return d;
    },
    discardPending: () => {
      if (userId) clearDraft(userId, scope);
      setPending(null);
      pendingRef.current = null;
    },
    clear: () => {
      if (userId) clearDraft(userId, scope);
      setPending(null);
      pendingRef.current = null;
    },
    restore,
  };
}
