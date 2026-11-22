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
  const loaded = useRef(false);
  valueRef.current = value;
  pendingRef.current = pending;

  useEffect(() => {
    if (!userId || loaded.current) return;
    loaded.current = true;
    const draft = loadDraft(userId, scope);
    if (draft && (draft.body || draft.title)) {
      setPending(draft);
      pendingRef.current = draft;
    }
  }, [userId, scope]);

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
