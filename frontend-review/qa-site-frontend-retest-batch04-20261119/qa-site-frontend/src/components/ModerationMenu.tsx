"use client";

import { useEffect, useRef } from "react";
import { COURSE_ARCHIVED_NOTICE } from "@/lib/utils";
import { ChevronDownIcon, EyeIcon, EyeOffIcon, RotateCcwIcon, TrashIcon } from "@/components/Icons";

export interface ModerationMenuState {
  hidden: boolean;
  deleted?: boolean;
}

/**
 * 教师操作菜单（回答/追问）：隐藏 / 取消隐藏 / 恢复（软删）/ 删除。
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

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (ref.current?.open && !ref.current.contains(e.target as Node)) {
        close();
      }
    };
    window.addEventListener("mousedown", onOutside);
    return () => window.removeEventListener("mousedown", onOutside);
  }, []);

  const itemClass =
    "flex h-10 w-full items-center gap-2 px-3 text-left text-sm text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:text-slate-300 disabled:hover:bg-transparent";

  return (
    <details ref={ref} className="relative inline-block" data-testid="moderation-menu">
      <summary
        className="inline-flex h-9 min-h-9 cursor-pointer list-none items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-50"
        title={archived ? notice : undefined}
      >
        <span>{label}</span>
        <ChevronDownIcon size={13} className="text-slate-400" />
      </summary>
      <div
        role="menu"
        className="absolute right-0 z-20 mt-1.5 min-w-36 overflow-hidden rounded-xl border border-slate-200/90 bg-white py-1 shadow-lg ring-1 ring-slate-900/5 sm:left-0 sm:right-auto"
      >
        {!state.hidden && (
          <button
            role="menuitem"
            type="button"
            className={itemClass}
            disabled={archived}
            onClick={() => {
              close();
              onHide();
            }}
          >
            <EyeOffIcon size={14} className="text-slate-400" />
            隐藏
          </button>
        )}
        {state.hidden && (
          <button
            role="menuitem"
            type="button"
            className={itemClass}
            disabled={archived}
            onClick={() => {
              close();
              onUnhide();
            }}
          >
            <EyeIcon size={14} className="text-indigo-500" />
            取消隐藏
          </button>
        )}
        {state.deleted && (
          <button
            role="menuitem"
            type="button"
            className={itemClass}
            disabled={archived}
            onClick={() => {
              close();
              onRestore();
            }}
          >
            <RotateCcwIcon size={14} className="text-emerald-600" />
            恢复
          </button>
        )}
        {!state.deleted && onDelete && (
          <button
            role="menuitem"
            type="button"
            className="flex h-10 w-full items-center gap-2 px-3 text-left text-sm text-rose-600 transition-colors hover:bg-rose-50 disabled:cursor-not-allowed disabled:text-slate-300 disabled:hover:bg-transparent"
            disabled={archived}
            onClick={() => {
              close();
              onDelete();
            }}
          >
            <TrashIcon size={14} />
            删除
          </button>
        )}
        {archived && <p className="border-t border-slate-100 px-3 py-1.5 text-xs text-slate-400">{notice}</p>}
      </div>
    </details>
  );
}
