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
    <div role="status" className="ui-notice ui-notice-warning flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
      <p className="flex min-w-0 items-center gap-2 break-words">
        <RotateCcwIcon size={15} className="shrink-0 text-amber-600" />
        <span>已检测到未提交的草稿{saved ? `（${saved}）` : ""}，可恢复或放弃。</span>
      </p>
      <div className="flex shrink-0 gap-2">
        <button
          type="button"
          onClick={onRestore}
          className="ui-btn ui-btn-secondary ui-btn-sm"
        >
          恢复草稿
        </button>
        <button
          type="button"
          onClick={onDiscard}
          className="ui-btn ui-btn-ghost ui-btn-sm text-amber-900"
        >
          放弃
        </button>
      </div>
    </div>
  );
}
