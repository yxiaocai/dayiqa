"use client";

import { useState } from "react";
import type { Comment } from "@/lib/types";
import { Avatar } from "@/components/Avatar";
import { MarkdownViewer } from "@/components/MarkdownViewer";
import { authorLabel, formatRelativeTime, isAnonymousAuthor } from "@/lib/utils";
import { useAuth } from "@/context/AuthContext";
import { ModerationMenu } from "@/components/ModerationMenu";
import { cn, errorMessage, rejectExternalImages } from "@/lib/utils";

/** 仅本课老师传入：追问的隐藏/取消隐藏/恢复；archived 时菜单禁用 */
export interface CommentModeration {
  archived: boolean;
  notice?: string;
  onHide: (id: string) => void | Promise<void>;
  onUnhide: (id: string) => void | Promise<void>;
  onRestore: (id: string) => void | Promise<void>;
}

export function CommentThread({
  comments,
  onReply,
  moderation,
}: {
  comments: Comment[];
  onReply?: (parentId: string | null, body: string) => Promise<void> | void;
  moderation?: CommentModeration;
}) {
  return (
    <div className="space-y-3">
      {comments.length === 0 && <p className="text-sm text-slate-400">还没有追问。</p>}
      {comments.map((c) => (
        <CommentItem key={c.id} comment={c} onReply={onReply} moderation={moderation} />
      ))}
      {onReply && <ReplyBox onSubmit={(body) => onReply(null, body)} placeholder="追问或补充…" />}
    </div>
  );
}

function CommentItem({
  comment,
  onReply,
  moderation,
}: {
  comment: Comment;
  onReply?: (parentId: string | null, body: string) => Promise<void> | void;
  moderation?: CommentModeration;
}) {
  const [open, setOpen] = useState(false);
  const name = authorLabel(comment.author);
  const anonymous = isAnonymousAuthor(comment.author);
  const hidden = !!comment.hiddenAt;
  return (
    <div className={cn("rounded-lg bg-slate-50 px-3 py-2", hidden && "opacity-60")} data-hidden={hidden ? "true" : undefined}>
      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
        <Avatar name={name} src={comment.author?.avatarUrl} anonymous={anonymous} size="sm" />
        <span className="font-medium text-slate-700">{name}</span>
        <span>{formatRelativeTime(comment.createdAt)}</span>
        {hidden && <span className="rounded-full bg-slate-200 px-2 py-0.5 font-medium text-slate-600">已隐藏</span>}
        {comment.deletedAt && <span className="rounded-full bg-rose-50 px-2 py-0.5 font-medium text-rose-700">已删除</span>}
        {moderation && (
          <ModerationMenu
            label="教师操作"
            state={{ hidden, deleted: !!comment.deletedAt }}
            archived={moderation.archived}
            notice={moderation.notice}
            onHide={() => void moderation.onHide(comment.id)}
            onUnhide={() => void moderation.onUnhide(comment.id)}
            onRestore={() => void moderation.onRestore(comment.id)}
          />
        )}
      </div>
      <div className="mt-1 pl-9">
        {comment.deleted || comment.body == null ? (
          <p className="text-sm italic text-slate-400">该追问已删除</p>
        ) : (
          <MarkdownViewer content={comment.body} attachments={comment.attachments} className="text-sm" />
        )}
        {onReply && !comment.parentId && (
          <button
            type="button"
            className="mt-1 text-xs text-indigo-600 hover:underline"
            onClick={() => setOpen((v) => !v)}
          >
            {open ? "取消回复" : "回复"}
          </button>
        )}
        {open && onReply && (
          <div className="mt-2">
            <ReplyBox
              placeholder={`回复 ${name}`}
              onSubmit={async (body) => {
                await onReply(comment.id, body);
                setOpen(false);
              }}
            />
          </div>
        )}
        {comment.replies && comment.replies.length > 0 && (
          <div className="mt-2 space-y-2 border-l-2 border-slate-200 pl-3">
            {comment.replies.map((r) => (
              <CommentItem key={r.id} comment={r} moderation={moderation} />
            ))}
          </div>
        )}
      </div>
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
      className="flex flex-col gap-2 sm:flex-row sm:flex-wrap"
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
        className="h-9 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
      />
      <button
        type="submit"
        disabled={pending || !value.trim()}
        className="h-9 rounded-lg bg-indigo-600 px-3 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
      >
        {pending ? "发送中…" : "发送"}
      </button>
      {error && <p className="break-words text-sm text-rose-600 sm:basis-full" role="alert">{error}</p>}
    </form>
  );
}
