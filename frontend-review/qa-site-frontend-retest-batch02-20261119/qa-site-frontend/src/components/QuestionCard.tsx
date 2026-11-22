import Link from "next/link";
import type { Question } from "@/lib/types";
import { Avatar } from "@/components/Avatar";
import { authorLabel, formatRelativeTime, isAnonymousAuthor, STATUS_LABEL } from "@/lib/utils";
import { cn } from "@/lib/utils";

export function QuestionCard({ question }: { question: Question }) {
  const name = authorLabel(question.author, question.isAnonymous);
  const anonymous = isAnonymousAuthor(question.author, question.isAnonymous);
  return (
    <article className="min-w-0 max-w-full overflow-hidden rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-indigo-200 hover:shadow-md sm:p-5">
      <div className="flex min-w-0 items-start gap-3">
        <div className="hidden w-16 shrink-0 flex-col items-center pt-1 text-center text-xs text-slate-500 sm:flex">
          <span className="text-base font-semibold text-slate-800">{question.voteCount}</span>
          点赞
          <span className="mt-2 text-base font-semibold text-slate-800">{question.answerCount}</span>
          回答
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            {question.pinnedAt && (
              <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700">置顶</span>
            )}
            <StatusBadge status={question.status} accepted={question.hasAcceptedAnswer} />
            {question.deletedAt && (
              <span className="rounded-full bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-700">已删除</span>
            )}
            {question.courseName && (
              <span className="max-w-full truncate rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                {question.courseName}
                {question.className ? ` · ${question.className}` : question.classId ? "" : " · 未分班"}
              </span>
            )}
          </div>
          <h2 className="mt-2 text-base font-semibold leading-snug break-words text-slate-900 sm:text-lg">
            <Link href={`/q/${question.id}`} className="hover:text-indigo-700">
              {question.title}
            </Link>
          </h2>
          {question.snippet ? (
            <p className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-600">{question.snippet}</p>
          ) : null}
          {question.tags.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {question.tags.map((tag) => (
                <span key={tag.id} className="rounded-md bg-indigo-50 px-1.5 py-0.5 text-xs text-indigo-700">
                  {tag.name}
                </span>
              ))}
            </div>
          )}
          <div className="mt-3 flex min-w-0 flex-wrap items-center gap-2 text-xs text-slate-500">
            <Avatar name={name} src={question.author?.avatarUrl} anonymous={anonymous} size="sm" />
            <span className="truncate">{name}</span>
            {question.editedAt && <span className="text-slate-400">已编辑</span>}
            <span>· {formatRelativeTime(question.createdAt)}</span>
            <span className="sm:hidden">· {question.voteCount} 赞 · {question.answerCount} 答</span>
            <span className="hidden sm:inline">· {question.viewCount} 次浏览</span>
          </div>
        </div>
      </div>
    </article>
  );
}

export function StatusBadge({ status, accepted }: { status: Question["status"]; accepted?: boolean }) {
  if (accepted) {
    return (
      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">已采纳</span>
    );
  }
  return (
    <span
      className={cn(
        "rounded-full px-2 py-0.5 text-xs font-medium",
        status === "open" && "bg-amber-50 text-amber-700",
        status === "answered" && "bg-sky-50 text-sky-700",
        status === "closed" && "bg-slate-100 text-slate-600",
        status === "hidden" && "bg-rose-50 text-rose-700",
      )}
    >
      {STATUS_LABEL[status] ?? status}
    </span>
  );
}
