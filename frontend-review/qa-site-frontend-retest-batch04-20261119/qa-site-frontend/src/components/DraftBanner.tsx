"use client";

import type { EditorDraft } from "@/lib/drafts";
import { RotateCcwIcon } from "@/components/Icons";

export function DraftBanner({
  draft,
  onRestore,
  onDiscard,
}: {
  draft: EditorDraft;
  onRestore: () => void;
  onDiscard: () => void;
}) {
  const saved = draft.savedAt
    ? new Date(draft.savedAt).toLocaleString("zh-CN", { hour12: false })
    : "";
  return (
    <div className="flex min-h-11 flex-col gap-2.5 rounded-2xl border border-amber-200/90 bg-amber-50/90 px-4 py-3 text-sm text-amber-950 sm:flex-row sm:items-center sm:justify-between">
      <p className="flex min-w-0 items-center gap-2 break-words">
        <RotateCcwIcon size={16} className="shrink-0 text-amber-700" />
        <span>已检测到未提交的草稿{saved ? `（${saved}）` : ""}，可恢复或放弃。</span>
      </p>
      <div className="flex shrink-0 gap-2">
        <button
          type="button"
          onClick={onRestore}
          className="inline-flex h-10 min-w-11 items-center rounded-xl bg-amber-700 px-3.5 text-sm font-medium text-white transition-colors hover:bg-amber-800"
        >
          恢复草稿
        </button>
        <button
          type="button"
          onClick={onDiscard}
          className="inline-flex h-10 min-w-11 items-center rounded-xl border border-amber-300 bg-white px-3.5 text-sm font-medium text-amber-900 transition-colors hover:bg-amber-100/50"
        >
          放弃
        </button>
      </div>
    </div>
  );
}
