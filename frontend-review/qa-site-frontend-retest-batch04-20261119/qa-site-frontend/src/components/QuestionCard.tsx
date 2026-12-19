import Link from "next/link";
import type { Question } from "@/lib/types";
import { Avatar } from "@/components/Avatar";
import { CheckIcon, MessageSquareIcon, PinIcon, ThumbsUpIcon } from "@/components/Icons";
import { authorLabel, cn, formatRelativeTime, isAnonymousAuthor, STATUS_LABEL } from "@/lib/utils";

/**
 * 问题条目。单独使用时是一张卡片；放进 `.qa-list` 容器时自动变成以细线分隔的列表行。
 * 左侧状态列让用户一眼区分「已采纳 / 有回答 / 无回答」。
 */
export function QuestionCard({ question }: { question: Question }) {
  const name = authorLabel(question.author, question.isAnonymous);
  const anonymous = isAnonymousAuthor(question.author, question.isAnonymous);
  const accepted = !!question.hasAcceptedAnswer;
  const answered = question.answerCount > 0;
  const classLabel = question.className ?? (question.classId ? "" : "未分班");

  return (
    <article className="qa-card qa-card-hover group relative min-w-0 max-w-full px-4 py-3.5 sm:px-5 sm:py-4">
      <div className="flex min-w-0 items-start gap-4">
        {/* 桌面端状态列 */}
        <div className="hidden w-[4.25rem] shrink-0 flex-col items-stretch gap-1.5 pt-0.5 text-center sm:flex">
          <div
            className={cn(
              "flex h-12 flex-col items-center justify-center rounded-lg border",
              accepted
                ? "border-emerald-600 bg-emerald-600 text-white"
                : answered
                  ? "border-slate-300 text-slate-700"
                  : "border-dashed border-slate-200 text-slate-400",
            )}
          >
            <span className="flex items-center gap-0.5 text-[15px] font-semibold leading-none tabular-nums">
              {accepted && <CheckIcon size={13} strokeWidth={2.4} />}
              {question.answerCount}
            </span>
            <span className="mt-1 text-[11px] leading-none">{accepted ? "已采纳" : "回答"}</span>
          </div>
          <span className="text-xs tabular-nums text-slate-400">
            {question.voteCount}
            <span className="ml-0.5">赞</span>
          </span>
        </div>

        <div className="min-w-0 flex-1">
          <h2 className="text-[15px] font-semibold leading-snug break-words text-slate-900 sm:text-base">
            <Link
              href={`/q/${question.id}`}
              className="rounded-sm transition-colors after:absolute after:inset-0 after:content-[''] group-hover:text-indigo-700"
            >
              {question.pinnedAt && (
                <>
                  <PinIcon size={13} className="mr-1 inline-block -translate-y-px text-slate-400" />
                  <span className="sr-only">置顶：</span>
                </>
              )}
              {question.title}
            </Link>
          </h2>

          {question.snippet ? (
            <p className="mt-1 line-clamp-2 break-words text-[13px] leading-relaxed text-slate-500">
              {question.snippet}
            </p>
          ) : null}

          <div className="mt-2 flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">
            <StatusBadge status={question.status} accepted={accepted} />
            {question.deletedAt && <span className="font-medium text-rose-600">已删除</span>}
            {question.courseName && (
              <span className="min-w-0 max-w-full truncate text-slate-600">
                {question.courseName}
                {classLabel ? <span className="text-slate-400"> · {classLabel}</span> : null}
              </span>
            )}
            {question.tags.map((tag) => (
              <span key={tag.id} className="text-slate-500">
                #{tag.name}
              </span>
            ))}

            <span className="ml-auto flex min-w-0 items-center gap-1.5 text-slate-400">
              <Avatar name={name} src={question.author?.avatarUrl} anonymous={anonymous} size="sm" />
              <span className="max-w-[8rem] truncate text-slate-600">{name}</span>
              {question.editedAt && <span>· 已编辑</span>}
              <span>· {formatRelativeTime(question.createdAt)}</span>
            </span>
          </div>

          {/* 移动端计数 */}
          <div className="mt-2 flex items-center gap-3 text-xs text-slate-400 sm:hidden">
            <span className="inline-flex items-center gap-1">
              <MessageSquareIcon size={12} />
              {question.answerCount} 回答
            </span>
            <span className="inline-flex items-center gap-1">
              <ThumbsUpIcon size={12} />
              {question.voteCount} 赞
            </span>
            <span>{question.viewCount} 浏览</span>
          </div>
        </div>
      </div>
    </article>
  );
}

const STATUS_TONE: Record<string, string> = {
  open: "text-amber-700",
  answered: "text-slate-600",
  closed: "text-slate-500",
  hidden: "text-rose-600",
};
const STATUS_DOT: Record<string, string> = {
  open: "bg-amber-500",
  answered: "bg-slate-400",
  closed: "bg-slate-300",
  hidden: "bg-rose-500",
};

/** 问题状态：圆点 + 文字，不依赖颜色单独传达含义。 */
export function StatusBadge({ status, accepted }: { status: Question["status"]; accepted?: boolean }) {
  if (accepted) {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 font-medium text-emerald-700">
        <CheckIcon size={12} strokeWidth={2.4} />
        已采纳
      </span>
    );
  }
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1.5 font-medium", STATUS_TONE[status])}>
      <span aria-hidden="true" className={cn("h-1.5 w-1.5 rounded-full", STATUS_DOT[status])} />
      {STATUS_LABEL[status] ?? status}
    </span>
  );
}
