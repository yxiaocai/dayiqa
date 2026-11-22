"use client";

import { useRef } from "react";
import { COURSE_ARCHIVED_NOTICE } from "@/lib/utils";

export interface ModerationMenuState {
  hidden: boolean;
  deleted?: boolean;
}

/**
 * 教师操作菜单（回答/追问）：隐藏 / 取消隐藏 / 恢复（软删）。
 * 归档课程：整个菜单禁用（规则 v1.0.6 第 3 条、v1.0.7 第 6 条）。
 */
export function ModerationMenu({
  state,
  archived,
  onHide,
  onUnhide,
  onRestore,
  onDelete,
  label = "教师操作",
  notice = COURSE_ARCHIVED_NOTICE,
}: {
  state: ModerationMenuState;
  archived: boolean;
  onHide: () => void;
  onUnhide: () => void;
  onRestore: () => void;
  onDelete?: () => void;
  label?: string;
  /** 禁用时的说明：归档课程为「课程已归档，只读」；已软删的问题下为「问题已删除，请先恢复问题」 */
  notice?: string;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  const close = () => ref.current?.removeAttribute("open");
  const itemClass = "block h-11 w-full px-3 text-left text-sm hover:bg-slate-50 disabled:cursor-not-allowed disabled:text-slate-300 disabled:hover:bg-transparent";
  return (
    <details ref={ref} className="relative inline-block" data-testid="moderation-menu">
      <summary
        className="inline-flex h-11 cursor-pointer list-none items-center text-xs font-medium text-slate-600"
        title={archived ? notice : undefined}
      >
        {label} ▾
      </summary>
      <div role="menu" className="absolute left-0 z-20 mt-1 min-w-32 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg">
        {!state.hidden && (
          <button role="menuitem" type="button" className={itemClass} disabled={archived} onClick={() => { close(); onHide(); }}>
            隐藏
          </button>
        )}
        {state.hidden && (
          <button role="menuitem" type="button" className={itemClass} disabled={archived} onClick={() => { close(); onUnhide(); }}>
            取消隐藏
          </button>
        )}
        {state.deleted && (
          <button role="menuitem" type="button" className={itemClass} disabled={archived} onClick={() => { close(); onRestore(); }}>
            恢复
          </button>
        )}
        {!state.deleted && onDelete && (
          <button role="menuitem" type="button" className={itemClass} disabled={archived} onClick={() => { close(); onDelete(); }}>
            删除
          </button>
        )}
        {archived && <p className="px-3 pb-2 text-xs text-slate-400">{notice}</p>}
      </div>
    </details>
  );
}
