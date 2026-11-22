"use client";

import { useState } from "react";
import type { Answer, Comment } from "@/lib/types";
import { Avatar } from "@/components/Avatar";
import { MarkdownViewer } from "@/components/MarkdownViewer";
import { CommentThread, type CommentModeration } from "@/components/CommentThread";
import { ModerationMenu } from "@/components/ModerationMenu";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { authorLabel, formatRelativeTime, COURSE_ROLE_LABEL, ROLE_LABEL } from "@/lib/utils";
import { cn } from "@/lib/utils";

export function AnswerItem({
  answer,
  canAccept = false,
  canOfficial = false,
  onVote,
  onAccept,
  onOfficial,
  moderation,
  commentModeration,
  comments = [],
  onComment,
  canDelete = false,
  onDelete,
}: {
  answer: Answer;
  canAccept?: boolean;
  canOfficial?: boolean;
  onVote?: (voted: boolean) => void;
  onAccept?: () => void;
  onOfficial?: () => void;
  /** 仅本课老师传入：回答的隐藏/取消隐藏/恢复/软删；archived 时菜单禁用 */
  moderation?: { archived: boolean; notice?: string; onHide: () => void | Promise<void>; onUnhide: () => void | Promise<void>; onRestore: () => void | Promise<void>; onDelete?: () => void | Promise<void> };
  canDelete?: boolean;
  onDelete?: () => void | Promise<void>;
  /** 仅本课老师传入：该回答下追问的治理 */
  commentModeration?: CommentModeration;
  comments?: Comment[];
  onComment?: (parentId: string | null, body: string) => Promise<void> | void;
}) {
  const [showComments, setShowComments] = useState(comments.length > 0);
  const [confirmHide, setConfirmHide] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const hidden = !!answer.hiddenAt;
  const name = authorLabel(answer.author);
  const role = answer.author?.courseRole ?? answer.author?.role;
  return (
    <article
      className={cn(
        "rounded-xl border bg-white p-4 sm:p-5",
        answer.isAccepted ? "border-emerald-300 ring-1 ring-emerald-100" : "border-slate-200",
        hidden && "bg-slate-50 opacity-70",
      )}
      data-hidden={hidden ? "true" : undefined}
    >
      <div className="flex gap-3">
        <div className="flex w-10 shrink-0 flex-col items-center gap-1">
          <button
            type="button"
            aria-label="点赞"
            onClick={() => onVote?.(!answer.voted)}
            className={cn(
              "flex h-9 w-9 items-center justify-center rounded-lg border text-sm font-semibold",
              answer.voted
                ? "border-indigo-300 bg-indigo-50 text-indigo-700"
                : "border-slate-200 text-slate-600 hover:bg-slate-50",
            )}
          >
            ▲
          </button>
          <span className="text-sm font-medium text-slate-800">{answer.voteCount}</span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            {hidden && (
              <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs font-medium text-slate-600">已隐藏</span>
            )}
            {answer.deletedAt && (
              <span className="rounded-full bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-700">已删除</span>
            )}
            {answer.isAccepted && (
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">
                已采纳
              </span>
            )}
            {answer.isOfficial && (
              <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700">
                官方回答
              </span>
            )}
            {(role === "teacher" || role === "owner") && (
              <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700">
                {role === "owner" ? "课程负责人" : "教师回答"}
              </span>
            )}
            {canAccept && !hidden && !answer.deletedAt && (
              <button type="button" onClick={onAccept} className="inline-flex h-11 items-center text-xs font-medium text-emerald-700">
                {answer.isAccepted ? "取消采纳" : "采纳该回答"}
              </button>
            )}
            {canOfficial && onOfficial && (
              <button type="button" onClick={onOfficial} className="inline-flex h-11 items-center text-xs font-medium text-indigo-700">
                {answer.isOfficial ? "取消官方" : "标为官方回答"}
              </button>
            )}
            {canDelete && !answer.deletedAt && (
              <button
                type="button"
                onClick={() => (answer.isAccepted ? undefined : void onDelete?.())}
                disabled={!!answer.isAccepted}
                title={answer.isAccepted ? "已被采纳的回答已锁定，须先取消采纳后再删除" : undefined}
                className="inline-flex h-11 items-center text-xs font-medium text-rose-700 disabled:cursor-not-allowed disabled:text-slate-400"
              >
                删除回答
              </button>
            )}
            {moderation && (
              <ModerationMenu
                state={{ hidden, deleted: !!answer.deletedAt }}
                archived={moderation.archived}
                notice={moderation.notice}
                onHide={() => (answer.isAccepted ? setConfirmHide(true) : void moderation.onHide())}
                onUnhide={() => void moderation.onUnhide()}
                onRestore={() => void moderation.onRestore()}
                onDelete={moderation.onDelete ? () => (answer.isAccepted ? setConfirmDelete(true) : void moderation.onDelete?.()) : undefined}
              />
            )}
          </div>
          <MarkdownViewer content={answer.body} attachments={answer.attachments} className="mt-2" />
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <Avatar name={name} src={answer.author?.avatarUrl} size="sm" />
            <span className="font-medium text-slate-700">{name}</span>
            {role && <span>{COURSE_ROLE_LABEL[role as "owner"] ?? ROLE_LABEL[role] ?? role}</span>}
            <span>· {formatRelativeTime(answer.createdAt)}</span>
            <button
              type="button"
              className="ml-auto text-indigo-600 hover:underline"
              onClick={() => setShowComments((v) => !v)}
            >
              {showComments ? "收起追问" : `追问 ${answer.commentCount}`}
            </button>
          </div>
          {showComments && (
            <div className="mt-3 border-t border-slate-100 pt-3">
              <CommentThread comments={comments} onReply={onComment} moderation={commentModeration} />
            </div>
          )}
        </div>
      </div>
      <ConfirmDialog
        open={confirmHide}
        message="隐藏后将取消采纳"
        confirmLabel="确认隐藏"
        onCancel={() => setConfirmHide(false)}
        onConfirm={() => {
          setConfirmHide(false);
          void moderation?.onHide();
        }}
      />
      <ConfirmDialog
        open={confirmDelete}
        message="删除后将取消采纳"
        confirmLabel="确认删除"
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => {
          setConfirmDelete(false);
          void moderation?.onDelete?.();
        }}
      />
    </article>
  );
}
