"use client";

import { useState } from "react";
import type { Comment } from "@/lib/types";
import { Avatar } from "@/components/Avatar";
import { MarkdownViewer } from "@/components/MarkdownViewer";
import { ModerationMenu } from "@/components/ModerationMenu";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { PencilIcon, ReplyIcon, TrashIcon } from "@/components/Icons";
import { useAuth } from "@/context/AuthContext";
import {
  authorLabel,
  cn,
  errorMessage,
  formatRelativeTime,
  isAnonymousAuthor,
  rejectExternalImages,
} from "@/lib/utils";

/** 仅本课老师传入：追问的隐藏/取消隐藏/恢复/删除；archived 时菜单禁用 */
export interface CommentModeration {
  archived: boolean;
  notice?: string;
  onHide: (id: string) => void | Promise<void>;
  onUnhide: (id: string) => void | Promise<void>;
  onRestore: (id: string) => void | Promise<void>;
  onDelete?: (id: string) => void | Promise<void>;
}

export function CommentThread({
  comments,
  onReply,
  onEdit,
  onDelete,
  canWrite = true,
  moderation,
}: {
  comments: Comment[];
  onReply?: (parentId: string | null, body: string) => Promise<void> | void;
  onEdit?: (id: string, body: string) => Promise<void> | void;
  onDelete?: (id: string) => Promise<void> | void;
  canWrite?: boolean;
  moderation?: CommentModeration;
}) {
  return (
    <div className="space-y-2.5">
      {comments.length === 0 && (
        <p className="py-1 text-sm text-slate-400">还没有追问，可在下方补充细节或继续讨论。</p>
      )}
      {comments.map((c) => (
        <CommentItem
          key={c.id}
          comment={c}
          onReply={onReply}
          onEdit={onEdit}
          onDelete={onDelete}
          canWrite={canWrite}
          moderation={moderation}
        />
      ))}
      {onReply && <ReplyBox onSubmit={(body) => onReply(null, body)} placeholder="写下追问或补充…" />}
    </div>
  );
}

function CommentItem({
  comment,
  onReply,
  onEdit,
  onDelete,
  canWrite = true,
  moderation,
}: {
  comment: Comment;
  onReply?: (parentId: string | null, body: string) => Promise<void> | void;
  onEdit?: (id: string, body: string) => Promise<void> | void;
  onDelete?: (id: string) => Promise<void> | void;
  canWrite?: boolean;
  moderation?: CommentModeration;
}) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editBody, setEditBody] = useState(comment.body ?? "");
  const [editPending, setEditPending] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const name = authorLabel(comment.author);
  const anonymous = isAnonymousAuthor(comment.author);
  const hidden = !!comment.hiddenAt;
  const deleted = !!(comment.deleted || comment.deletedAt || comment.body == null);
  const isAuthor = !!(user && comment.author?.id && user.id === comment.author.id);
  const canAuthorEdit = isAuthor && canWrite && !deleted && !!onEdit;
  const canAuthorDelete = isAuthor && canWrite && !deleted && !!onDelete && !moderation;

  return (
    <div
      className={cn(
        "rounded-xl border border-slate-200/70 bg-slate-50/80 px-3.5 py-2.5 transition-colors",
        hidden && "opacity-65",
      )}
      data-hidden={hidden ? "true" : undefined}
    >
      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
        <Avatar name={name} src={comment.author?.avatarUrl} anonymous={anonymous} size="sm" />
        <span className="font-medium text-slate-800">{name}</span>
        <span className="text-slate-400">{formatRelativeTime(comment.createdAt)}</span>
        {comment.updatedAt && comment.updatedAt !== comment.createdAt && !deleted && (
          <span className="text-[11px] text-slate-400">已编辑</span>
        )}
        {hidden && (
          <span className="rounded-full bg-slate-200 px-2 py-0.5 font-medium text-slate-600">
            已隐藏
          </span>
        )}
        {comment.deletedAt && (
          <span className="rounded-full bg-rose-50 px-2 py-0.5 font-medium text-rose-700">
            已删除
          </span>
        )}
        <div className="ml-auto flex items-center gap-1">
          {canAuthorEdit && !editing && (
            <button
              type="button"
              onClick={() => {
                setEditBody(comment.body ?? "");
                setEditError(null);
                setEditing(true);
              }}
              className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-medium text-slate-500 transition-colors hover:bg-white hover:text-indigo-700"
            >
              <PencilIcon size={12} />
              编辑
            </button>
          )}
          {canAuthorDelete && !editing && (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-medium text-slate-500 transition-colors hover:bg-rose-50 hover:text-rose-600"
            >
              <TrashIcon size={12} />
              删除
            </button>
          )}
          {moderation && (
            <ModerationMenu
              label="教师操作"
              state={{ hidden, deleted: !!comment.deletedAt }}
              archived={moderation.archived}
              notice={moderation.notice}
              onHide={() => void moderation.onHide(comment.id)}
              onUnhide={() => void moderation.onUnhide(comment.id)}
              onRestore={() => void moderation.onRestore(comment.id)}
              onDelete={moderation.onDelete ? () => setConfirmDelete(true) : undefined}
            />
          )}
        </div>
      </div>

      <div className="mt-1.5 pl-9">
        {editing ? (
          <form
            className="space-y-2"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!editBody.trim() || editPending) return;
              setEditError(null);
              const imgErr = rejectExternalImages(editBody);
              if (imgErr) {
                setEditError(imgErr);
                return;
              }
              setEditPending(true);
              try {
                await onEdit?.(comment.id, editBody.trim());
                setEditing(false);
              } catch (err) {
                setEditError(errorMessage(err));
              } finally {
                setEditPending(false);
              }
            }}
          >
            <textarea
              value={editBody}
              onChange={(e) => setEditBody(e.target.value)}
              rows={2}
              maxLength={2000}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
            />
            {editError && (
              <p className="text-xs text-rose-600" role="alert">
                {editError}
              </p>
            )}
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={editPending || !editBody.trim()}
                className="inline-flex h-9 items-center rounded-lg bg-indigo-600 px-3 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {editPending ? "保存中…" : "保存"}
              </button>
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="inline-flex h-9 items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                取消
              </button>
            </div>
          </form>
        ) : deleted ? (
          <p className="text-sm italic text-slate-400">该追问已删除</p>
        ) : (
          <MarkdownViewer content={comment.body ?? ""} attachments={comment.attachments} className="text-sm" />
        )}

        {onReply && !comment.parentId && !deleted && !editing && (
          <button
            type="button"
            className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:text-indigo-700 hover:underline"
            onClick={() => setOpen((v) => !v)}
          >
            <ReplyIcon size={12} />
            {open ? "取消回复" : "回复"}
          </button>
        )}

        {open && onReply && (
          <div className="mt-2">
            <ReplyBox
              placeholder={`回复 ${name}…`}
              onSubmit={async (body) => {
                await onReply(comment.id, body);
                setOpen(false);
              }}
            />
          </div>
        )}

        {comment.replies && comment.replies.length > 0 && (
          <div className="mt-2.5 space-y-2 border-l-2 border-indigo-100 pl-3">
            {comment.replies.map((r) => (
              <CommentItem
                key={r.id}
                comment={r}
                onEdit={onEdit}
                onDelete={onDelete}
                canWrite={canWrite}
                moderation={moderation}
              />
            ))}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title="删除追问"
        message="确认删除这条追问吗？删除后其他同学将无法看到。"
        confirmLabel="确认删除"
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => {
          setConfirmDelete(false);
          if (moderation?.onDelete) {
            void moderation.onDelete(comment.id);
          } else {
            void onDelete?.(comment.id);
          }
        }}
      />
    </div>
  );
}

function ReplyBox({
  onSubmit,
  placeholder,
}: {
  onSubmit: (body: string) => Promise<void> | void;
  placeholder?: string;
}) {
  const { user } = useAuth();
  const [value, setValue] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!user) return null;
  return (
    <form
      className="flex flex-col gap-2 pt-1 sm:flex-row sm:flex-wrap"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!value.trim() || pending) return;
        setError(null);
        const imageErr = rejectExternalImages(value);
        if (imageErr) {
          setError(imageErr);
          return;
        }
        setPending(true);
        try {
          await onSubmit(value.trim());
          setValue("");
        } catch (err) {
          setError(errorMessage(err));
        } finally {
          setPending(false);
        }
      }}
    >
      <input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={placeholder ?? "写下追问…"}
        maxLength={2000}
        className="h-10 flex-1 rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none transition-colors focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
      />
      <button
        type="submit"
        disabled={pending || !value.trim()}
        className="h-10 rounded-xl bg-indigo-600 px-4 text-sm font-medium text-white shadow-2xs transition-colors hover:bg-indigo-700 disabled:opacity-50"
      >
        {pending ? "发送中…" : "发送"}
      </button>
      {error && (
        <p className="break-words text-sm text-rose-600 sm:basis-full" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
