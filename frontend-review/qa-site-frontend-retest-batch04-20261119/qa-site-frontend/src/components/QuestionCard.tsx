import Link from "next/link";
import type { Question } from "@/lib/types";
import { Avatar } from "@/components/Avatar";
import {
  CheckCircleIcon,
  EyeIcon,
  MessageSquareIcon,
  PinIcon,
  ThumbsUpIcon,
} from "@/components/Icons";
import { authorLabel, cn, formatRelativeTime, isAnonymousAuthor, STATUS_LABEL } from "@/lib/utils";

export function QuestionCard({ question }: { question: Question }) {
  const name = authorLabel(question.author, question.isAnonymous);
  const anonymous = isAnonymousAuthor(question.author, question.isAnonymous);
  const answered = question.hasAcceptedAnswer || question.answerCount > 0;

  return (
    <article className="qa-card qa-card-hover group min-w-0 max-w-full overflow-hidden p-4 sm:p-5">
      <div className="flex min-w-0 items-start gap-4">
        <div className="hidden w-16 shrink-0 flex-col gap-2 pt-0.5 text-center sm:flex">
          <div
            className={cn(
              "rounded-xl border px-2 py-1.5",
              question.hasAcceptedAnswer
                ? "border-emerald-200 bg-emerald-50/90 text-emerald-700"
                : answered
                  ? "border-indigo-100 bg-indigo-50/70 text-indigo-700"
                  : "border-slate-200/80 bg-slate-50/70 text-slate-500",
            )}
          >
            <div className="text-base font-bold leading-tight">{question.answerCount}</div>
            <div className="mt-0.5 text-[11px] font-medium">
              {question.hasAcceptedAnswer ? "已采纳" : "回答"}
            </div>
          </div>
          <div className="flex items-center justify-center gap-1 text-xs text-slate-500" title="点赞数">
            <ThumbsUpIcon size={12} className="text-slate-400" />
            <span className="font-medium text-slate-700">{question.voteCount}</span>
          </div>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            {question.pinnedAt && (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700 ring-1 ring-inset ring-amber-200/70">
                <PinIcon size={11} />
                置顶
              </span>
            )}
            <StatusBadge status={question.status} accepted={question.hasAcceptedAnswer} />
            {question.deletedAt && (
              <span className="rounded-full bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-700 ring-1 ring-inset ring-rose-200/70">
                已删除
              </span>
            )}
            {question.courseName && (
              <span className="max-w-full truncate rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                {question.courseName}
                {question.className ? ` · ${question.className}` : question.classId ? "" : " · 未分班"}
              </span>
            )}
          </div>

          <h2 className="mt-2 text-base font-semibold leading-snug tracking-tight break-words text-slate-900 sm:text-[17px]">
            <Link
              href={`/q/${question.id}`}
              className="transition-colors group-hover:text-indigo-700"
            >
              {question.title}
            </Link>
          </h2>

          {question.snippet ? (
            <p className="mt-1.5 line-clamp-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-600">
              {question.snippet}
            </p>
          ) : null}

          {question.tags.length > 0 && (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {question.tags.map((tag) => (
                <span
                  key={tag.id}
                  className="rounded-lg bg-indigo-50/80 px-2 py-0.5 text-xs font-medium text-indigo-700 ring-1 ring-inset ring-indigo-100"
                >
                  #{tag.name}
                </span>
              ))}
            </div>
          )}

          <div className="mt-3.5 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-slate-100 pt-2.5 text-xs text-slate-500">
            <div className="flex min-w-0 items-center gap-2">
              <Avatar name={name} src={question.author?.avatarUrl} anonymous={anonymous} size="sm" />
              <span className="truncate font-medium text-slate-700">{name}</span>
              {question.editedAt && (
                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-400">
                  已编辑
                </span>
              )}
              <span className="text-slate-400">· {formatRelativeTime(question.createdAt)}</span>
            </div>

            <div className="ml-auto flex items-center gap-3 text-slate-400">
              <span className="inline-flex items-center gap-1 sm:hidden">
                <ThumbsUpIcon size={12} />
                {question.voteCount}
              </span>
              <span className="inline-flex items-center gap-1 sm:hidden">
                <MessageSquareIcon size={12} />
                {question.answerCount}
              </span>
              <span className="hidden items-center gap-1 sm:inline-flex">
                <EyeIcon size={13} />
                {question.viewCount} 浏览
              </span>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}

export function StatusBadge({ status, accepted }: { status: Question["status"]; accepted?: boolean }) {
  if (accepted) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 ring-1 ring-inset ring-emerald-200/80">
        <CheckCircleIcon size={11} />
        已采纳
      </span>
    );
  }
  return (
    <span
      className={cn(
        "rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset",
        status === "open" && "bg-amber-50 text-amber-700 ring-amber-200/80",
        status === "answered" && "bg-sky-50 text-sky-700 ring-sky-200/80",
        status === "closed" && "bg-slate-100 text-slate-600 ring-slate-200/80",
        status === "hidden" && "bg-rose-50 text-rose-700 ring-rose-200/80",
      )}
    >
      {STATUS_LABEL[status] ?? status}
    </span>
  );
}
