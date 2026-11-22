"use client";

import type { EditorDraft } from "@/lib/drafts";

export function DraftBanner({
  draft,
  onRestore,
  onDiscard,
}: {
  draft: EditorDraft;
  onRestore: () => void;
  onDiscard: () => void;
}) {
  const saved = draft.savedAt ? new Date(draft.savedAt).toLocaleString("zh-CN", { hour12: false }) : "";
  return (
    <div className="flex min-h-11 flex-col gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 sm:flex-row sm:items-center sm:justify-between">
      <p className="min-w-0 break-words">已检测到未提交的草稿{saved ? `（${saved}）` : ""}，可恢复或放弃。</p>
      <div className="flex shrink-0 gap-2">
        <button type="button" onClick={onRestore} className="inline-flex h-11 min-w-11 items-center rounded-lg bg-amber-700 px-3 text-sm font-medium text-white">
          恢复草稿
        </button>
        <button type="button" onClick={onDiscard} className="inline-flex h-11 min-w-11 items-center rounded-lg border border-amber-300 bg-white px-3 text-sm font-medium text-amber-800">
          放弃
        </button>
      </div>
    </div>
  );
}
