"use client";

import { useState } from "react";
import type { Answer, Comment } from "@/lib/types";
import { Avatar } from "@/components/Avatar";
import { MarkdownViewer } from "@/components/MarkdownViewer";
import { MarkdownEditor } from "@/components/MarkdownEditor";
import { CommentThread, type CommentModeration } from "@/components/CommentThread";
import { ModerationMenu } from "@/components/ModerationMenu";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import {
  AwardIcon,
  CheckCircleIcon,
  MessageSquareIcon,
  PencilIcon,
  SparklesIcon,
  ThumbsUpIcon,
  TrashIcon,
} from "@/components/Icons";
import {
  authorLabel,
  cn,
  COURSE_ROLE_LABEL,
  errorMessage,
  formatRelativeTime,
  hasRichContent,
  rejectExternalImages,
  ROLE_LABEL,
} from "@/lib/utils";

export function AnswerItem({
  answer,
  canAccept = false,
  canOfficial = false,
  canEdit = false,
  canDelete = false,
  canWriteComments = true,
  onVote,
  onAccept,
  onOfficial,
  onEdit,
  onDelete,
  moderation,
  commentModeration,
  comments = [],
  onComment,
  onEditComment,
  onDeleteComment,
}: {
  answer: Answer;
  canAccept?: boolean;
  canOfficial?: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
  canWriteComments?: boolean;
  onVote?: (voted: boolean) => void;
  onAccept?: () => void;
  onOfficial?: () => void;
  onEdit?: (body: string) => Promise<void> | void;
  onDelete?: () => void | Promise<void>;
  /** 仅本课老师传入：回答的隐藏/取消隐藏/恢复/软删；archived 时菜单禁用 */
  moderation?: {
    archived: boolean;
    notice?: string;
    onHide: () => void | Promise<void>;
    onUnhide: () => void | Promise<void>;
    onRestore: () => void | Promise<void>;
    onDelete?: () => void | Promise<void>;
  };
  /** 仅本课老师传入：该回答下追问的治理 */
  commentModeration?: CommentModeration;
  comments?: Comment[];
  onComment?: (parentId: string | null, body: string) => Promise<void> | void;
  onEditComment?: (id: string, body: string) => Promise<void> | void;
  onDeleteComment?: (id: string) => Promise<void> | void;
}) {
  const [showComments, setShowComments] = useState(comments.length > 0);
  const [editing, setEditing] = useState(false);
  const [editBody, setEditBody] = useState(answer.body);
  const [editError, setEditError] = useState<string | null>(null);
  const [editPending, setEditPending] = useState(false);
  const [confirmHide, setConfirmHide] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmAuthorDelete, setConfirmAuthorDelete] = useState(false);

  const hidden = !!answer.hiddenAt;
  const name = authorLabel(answer.author);
  const role = answer.author?.courseRole ?? answer.author?.role;

  return (
    <article
      className={cn(
        "qa-card p-4 sm:p-5",
        answer.isAccepted && "border-emerald-300/90 bg-gradient-to-b from-emerald-50/35 to-white ring-1 ring-emerald-200/70",
        hidden && "bg-slate-50/90 opacity-75",
      )}
      data-hidden={hidden ? "true" : undefined}
    >
      <div className="flex items-start gap-3 sm:gap-4">
        <div className="flex w-11 shrink-0 flex-col items-center gap-1">
          <button
            type="button"
            aria-label={answer.voted ? "取消点赞" : "点赞"}
            onClick={() => onVote?.(!answer.voted)}
            className={cn(
              "flex h-10 w-10 items-center justify-center rounded-xl border transition-all",
              answer.voted
                ? "border-indigo-300 bg-indigo-50 text-indigo-700 shadow-2xs"
                : "border-slate-200 bg-white text-slate-500 hover:border-indigo-200 hover:bg-indigo-50/40 hover:text-indigo-600",
            )}
          >
            <ThumbsUpIcon size={16} />
          </button>
          <span className="text-xs font-semibold text-slate-700">{answer.voteCount}</span>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            {hidden && (
              <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                已隐藏
              </span>
            )}
            {answer.deletedAt && (
              <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-medium text-rose-700 ring-1 ring-inset ring-rose-200/80">
                已删除
              </span>
            )}
            {answer.isAccepted && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-inset ring-emerald-200/80">
                <CheckCircleIcon size={12} />
                已采纳
              </span>
            )}
            {answer.isOfficial && (
              <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700 ring-1 ring-inset ring-indigo-200/80">
                <SparklesIcon size={12} />
                官方回答
              </span>
            )}
            {(role === "teacher" || role === "owner") && (
              <span className="inline-flex items-center gap-1 rounded-full bg-violet-50 px-2.5 py-0.5 text-xs font-medium text-violet-700 ring-1 ring-inset ring-violet-200/80">
                <AwardIcon size={12} />
                {role === "owner" ? "课程负责人" : "教师回答"}
              </span>
            )}

            <div className="ml-auto flex flex-wrap items-center gap-1.5">
              {canAccept && !hidden && !answer.deletedAt && (
                <button
                  type="button"
                  onClick={onAccept}
                  className={cn(
                    "inline-flex h-9 items-center gap-1 rounded-lg border px-2.5 text-xs font-medium transition-colors",
                    answer.isAccepted
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100/70"
                      : "border-emerald-200 bg-white text-emerald-700 hover:bg-emerald-50",
                  )}
                >
                  <CheckCircleIcon size={13} />
                  {answer.isAccepted ? "取消采纳" : "采纳该回答"}
                </button>
              )}
              {canOfficial && onOfficial && (
                <button
                  type="button"
                  onClick={onOfficial}
                  className="inline-flex h-9 items-center gap-1 rounded-lg border border-indigo-200 bg-white px-2.5 text-xs font-medium text-indigo-700 transition-colors hover:bg-indigo-50"
                >
                  <SparklesIcon size={13} />
                  {answer.isOfficial ? "取消官方" : "标为官方回答"}
                </button>
              )}
              {canEdit && onEdit && !answer.deletedAt && !editing && (
                <button
                  type="button"
                  onClick={() => {
                    if (answer.isAccepted) return;
                    setEditBody(answer.body);
                    setEditError(null);
                    setEditing(true);
                  }}
                  disabled={!!answer.isAccepted}
                  title={answer.isAccepted ? "已被采纳的回答已锁定，须先取消采纳后再编辑" : undefined}
                  className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-indigo-700 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <PencilIcon size={12} />
                  编辑
                </button>
              )}
              {canDelete && !answer.deletedAt && (
                <button
                  type="button"
                  onClick={() => (answer.isAccepted ? undefined : setConfirmAuthorDelete(true))}
                  disabled={!!answer.isAccepted}
                  title={answer.isAccepted ? "已被采纳的回答已锁定，须先取消采纳后再删除" : undefined}
                  className="inline-flex h-9 items-center gap-1 rounded-lg border border-rose-200/80 bg-white px-2.5 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-50 disabled:cursor-not-allowed disabled:border-slate-200 disabled:text-slate-400 disabled:hover:bg-white"
                >
                  <TrashIcon size={12} />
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
                  onDelete={
                    moderation.onDelete
                      ? () => (answer.isAccepted ? setConfirmDelete(true) : void moderation.onDelete?.())
                      : undefined
                  }
                />
              )}
            </div>
          </div>

          {editing ? (
            <form
              className="mt-3 space-y-3"
              onSubmit={async (e) => {
                e.preventDefault();
                setEditError(null);
                if (!editBody.trim() && !hasRichContent(editBody)) {
                  setEditError("回答不能为空");
                  return;
                }
                const imgErr = rejectExternalImages(editBody);
                if (imgErr) {
                  setEditError(imgErr);
                  return;
                }
                setEditPending(true);
                try {
                  await onEdit?.(editBody);
                  setEditing(false);
                } catch (err) {
                  setEditError(errorMessage(err));
                } finally {
                  setEditPending(false);
                }
              }}
            >
              <MarkdownEditor
                value={editBody}
                onChange={setEditBody}
                height={240}
                placeholder="编辑你的回答…"
              />
              {editError && (
                <p className="text-sm text-rose-600" role="alert">
                  {editError}
                </p>
              )}
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={editPending}
                  className="inline-flex h-10 items-center rounded-xl bg-indigo-600 px-4 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {editPending ? "保存中…" : "保存修改"}
                </button>
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="inline-flex h-10 items-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-600 hover:bg-slate-50"
                >
                  取消
                </button>
              </div>
            </form>
          ) : (
            <MarkdownViewer content={answer.body} attachments={answer.attachments} className="mt-3" />
          )}

          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
            <Avatar name={name} src={answer.author?.avatarUrl} size="sm" />
            <span className="font-medium text-slate-800">{name}</span>
            {role && (
              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600">
                {COURSE_ROLE_LABEL[role as "owner"] ?? ROLE_LABEL[role] ?? role}
              </span>
            )}
            <span className="text-slate-400">· {formatRelativeTime(answer.createdAt)}</span>
            {answer.updatedAt && answer.updatedAt !== answer.createdAt && (
              <span className="text-slate-400">· 已编辑</span>
            )}
            <button
              type="button"
              className="ml-auto inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-indigo-600 transition-colors hover:bg-indigo-50"
              onClick={() => setShowComments((v) => !v)}
            >
              <MessageSquareIcon size={13} />
              {showComments ? "收起追问" : `追问 ${answer.commentCount}`}
            </button>
          </div>

          {showComments && (
            <div className="mt-3 border-t border-slate-100 pt-3">
              <CommentThread
                comments={comments}
                onReply={onComment}
                onEdit={onEditComment}
                onDelete={onDeleteComment}
                canWrite={canWriteComments}
                moderation={commentModeration}
              />
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={confirmHide}
        title="隐藏已采纳回答"
        message="隐藏后将取消采纳，确认继续隐藏吗？"
        confirmLabel="确认隐藏"
        onCancel={() => setConfirmHide(false)}
        onConfirm={() => {
          setConfirmHide(false);
          void moderation?.onHide();
        }}
      />
      <ConfirmDialog
        open={confirmDelete}
        title="删除已采纳回答"
        message="删除后将取消采纳，确认继续删除吗？"
        confirmLabel="确认删除"
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => {
          setConfirmDelete(false);
          void moderation?.onDelete?.();
        }}
      />
      <ConfirmDialog
        open={confirmAuthorDelete}
        title="删除回答"
        message="确认删除你的这条回答吗？"
        confirmLabel="确认删除"
        onCancel={() => setConfirmAuthorDelete(false)}
        onConfirm={() => {
          setConfirmAuthorDelete(false);
          void onDelete?.();
        }}
      />
    </article>
  );
}
