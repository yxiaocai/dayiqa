"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import type { Answer, Comment, Course, Question } from "@/lib/types";
import {
  acceptAnswer,
  createAnswer,
  createComment,
  deleteAnswer,
  deleteComment,
  deleteQuestion,
  getCourse,
  getQuestion,
  hideAnswer,
  hideComment,
  hideQuestion,
  listAnswers,
  listComments,
  pinQuestion,
  restoreAnswer,
  restoreComment,
  restoreQuestion,
  setAnswerOfficial,
  updateAnswer,
  updateComment,
  updateQuestion,
  voteAnswer,
  voteQuestion,
} from "@/lib/api";
import { Avatar } from "@/components/Avatar";
import { MarkdownViewer } from "@/components/MarkdownViewer";
import { MarkdownEditor } from "@/components/MarkdownEditor";
import { DraftBanner } from "@/components/DraftBanner";
import { AnswerItem } from "@/components/AnswerItem";
import { CommentThread, type CommentModeration } from "@/components/CommentThread";
import { StatusBadge } from "@/components/QuestionCard";
import { DetailPageSkeleton } from "@/components/Skeleton";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { ArchivedNotice, DraftNotice } from "@/components/ArchivedNotice";
import {
  ChevronLeftIcon,
  EyeIcon,
  EyeOffIcon,
  LockIcon,
  MessageSquareIcon,
  PencilIcon,
  PinIcon,
  RotateCcwIcon,
  ThumbsUpIcon,
  TrashIcon,
  UnlockIcon,
} from "@/components/Icons";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { useDraftAutosave } from "@/hooks/useDraftAutosave";
import {
  authorLabel,
  cn,
  errorMessage,
  formatDateTime,
  formatRelativeTime,
  hasRichContent,
  invalidStateMessage,
  isAnonymousAuthor,
  isArchivedCourse,
  isClosedQuestion,
  isDraftCourse,
  isTeachingRole,
  QUESTION_CLOSED_NOTICE,
  rejectExternalImages,
} from "@/lib/utils";

export function QuestionDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const router = useRouter();
  const { user } = useAuth();
  const toast = useToast();

  const [question, setQuestion] = useState<Question | null>(null);
  const [course, setCourse] = useState<Course | null>(null);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [answerSort, setAnswerSort] = useState<"createdAt" | "voteCount">("createdAt");
  const [qComments, setQComments] = useState<Comment[]>([]);
  const [aComments, setAComments] = useState<Record<string, Comment[]>>({});
  const [error, setError] = useState<string | null>(null);
  const [settledId, setSettledId] = useState<string | null>(null);
  const loading = settledId !== id;
  const [draft, setDraft] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmDeleteQuestion, setConfirmDeleteQuestion] = useState(false);

  const autosave = useDraftAutosave(user?.id, `answer:${id}`, { body: draft });

  const fetchAll = useCallback(
    async (sortMode: "createdAt" | "voteCount" = answerSort) => {
      const q = await getQuestion(id);
      let nextCourse: Course | null = null;
      try {
        nextCourse = (await getCourse(q.data.courseId)).data;
      } catch {
        nextCourse = null;
      }
      const includeDeleted = nextCourse?.myRole === "owner" || nextCourse?.myRole === "teacher";
      const [a, c] = await Promise.all([
        listAnswers(id, sortMode, { includeDeleted }),
        listComments({ questionId: id, includeDeleted }),
      ]);
      const map: Record<string, Comment[]> = {};
      await Promise.all(
        a.data.map(async (ans) => {
          const res = await listComments({ answerId: ans.id, includeDeleted });
          map[ans.id] = res.data;
        }),
      );
      return { question: q.data, course: nextCourse, answers: a.data, qComments: c.data, aComments: map };
    },
    [id, answerSort],
  );

  const apply = useCallback((d: Awaited<ReturnType<typeof fetchAll>>) => {
    setQuestion(d.question);
    setCourse(d.course);
    setAnswers(d.answers);
    setQComments(d.qComments);
    setAComments(d.aComments);
  }, []);

  const reload = useCallback(
    async (sortMode?: "createdAt" | "voteCount") => {
      apply(await fetchAll(sortMode ?? answerSort));
    },
    [apply, fetchAll, answerSort],
  );

  useEffect(() => {
    let cancelled = false;
    void fetchAll()
      .then((d) => {
        if (cancelled) return;
        apply(d);
        setError(null);
      })
      .catch((e: Error) => {
        if (!cancelled) {
          setQuestion(null);
          setError(e.message);
        }
      })
      .finally(() => {
        if (!cancelled) setSettledId(id);
      });
    return () => {
      cancelled = true;
    };
  }, [fetchAll, apply, id]);

  if (loading) {
    return <DetailPageSkeleton />;
  }
  if (!question) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <div className="qa-card p-8">
          <h1 className="text-xl font-semibold text-slate-900">未找到该问题</h1>
          <p className="mt-2 text-sm text-slate-500">{error ?? "问题不存在，或你没有查看权限。"}</p>
          <div className="mt-6 flex justify-center">
            <Link
              href="/"
              className="inline-flex h-11 items-center gap-1 rounded-xl bg-indigo-600 px-5 text-sm font-medium text-white hover:bg-indigo-700"
            >
              <ChevronLeftIcon size={16} />
              返回列表
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const name = authorLabel(question.author, question.isAnonymous);
  const anonymous = isAnonymousAuthor(question.author, question.isAnonymous);
  const isAuthor = !!user && user.id === question.author?.id;
  const teaching = isTeachingRole(course?.myRole);
  const archived = isArchivedCourse(course);
  const draftCourse = isDraftCourse(course);
  const closed = isClosedQuestion(question);
  const deleted = !!question.deletedAt;
  const readonly = archived || deleted;
  const cannotCreate = readonly || draftCourse || closed;
  const canAccept = !archived && !deleted && (isAuthor || teaching);
  const canGovern = !archived && !deleted && teaching;
  const canDeleteQuestion = !readonly && !question.hasAcceptedAnswer && (canGovern || isAuthor);
  const stateHint = invalidStateMessage({ course, question });

  const run = async (fn: () => Promise<unknown>, successMsg?: string) => {
    setActionError(null);
    try {
      await fn();
      await reload();
      if (successMsg) toast.success(successMsg);
    } catch (err) {
      setActionError(errorMessage(err, stateHint));
    }
  };

  const commentModeration: CommentModeration | undefined = teaching
    ? {
        archived: readonly,
        notice: archived ? undefined : "问题已删除，请先恢复问题",
        onHide: (cid) => run(() => hideComment(cid, true), "已隐藏追问"),
        onUnhide: (cid) => run(() => hideComment(cid, false), "已取消隐藏"),
        onRestore: (cid) => run(() => restoreComment(cid), "已恢复追问"),
        onDelete: (cid) => run(() => deleteComment(cid), "已删除追问"),
      }
    : undefined;

  return (
    <div className="mx-auto w-full max-w-4xl min-w-0 px-4 py-5 sm:px-5 sm:py-6">
      <Link
        href="/"
        className="inline-flex h-9 items-center gap-1 rounded-lg px-2 text-xs font-medium text-slate-500 transition-colors hover:bg-white hover:text-indigo-700"
      >
        <ChevronLeftIcon size={15} />
        返回问题列表
      </Link>

      {/* 状态提示条 */}
      <div className="mt-3 space-y-2.5">
        {archived && <ArchivedNotice />}
        {draftCourse && !archived && <DraftNotice />}
        {closed && !archived && !draftCourse && !deleted && (
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-100/80 px-3.5 py-2.5 text-sm text-slate-700">
            <LockIcon size={15} className="shrink-0 text-slate-500" />
            <span>{QUESTION_CLOSED_NOTICE}</span>
          </div>
        )}
        {question.status === "hidden" && !archived && !deleted && (isAuthor || teaching) && (
          <div className="flex items-center gap-2 rounded-xl border border-rose-200/80 bg-rose-50/80 px-3.5 py-2.5 text-sm text-rose-800">
            <EyeOffIcon size={15} className="shrink-0 text-rose-600" />
            <span>当前问题已隐藏。请先取消隐藏，再关闭或重新打开问题。</span>
          </div>
        )}
        {deleted && (
          <div
            className="flex flex-wrap items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3"
            data-testid="deleted-banner"
          >
            <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-medium text-rose-700">
              已删除
            </span>
            <span className="text-sm text-rose-800">该问题已被删除，仅本课老师可见。</span>
            {teaching && (
              <button
                type="button"
                disabled={archived}
                className="ml-auto inline-flex h-9 items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 text-xs font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-40"
                onClick={() => void run(() => restoreQuestion(question.id), "已恢复问题")}
              >
                <RotateCcwIcon size={13} />
                恢复问题
              </button>
            )}
          </div>
        )}
      </div>

      {/* 主问题卡片 */}
      <section className="qa-card mt-3 p-4 sm:p-6">
        <div className="flex flex-wrap items-center gap-1.5">
          {question.pinnedAt && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700 ring-1 ring-inset ring-amber-200/80">
              <PinIcon size={11} />
              置顶
            </span>
          )}
          <StatusBadge status={question.status} accepted={question.hasAcceptedAnswer} />
          {question.courseName && (
            <span className="max-w-full truncate rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
              {question.courseName}
              {question.className ? ` · ${question.className}` : " · 未分班"}
            </span>
          )}
          {question.tags.map((tag) => (
            <span
              key={tag.id}
              className="rounded-lg bg-indigo-50/80 px-2 py-0.5 text-xs font-medium text-indigo-700 ring-1 ring-inset ring-indigo-100"
            >
              #{tag.name}
            </span>
          ))}
        </div>

        <h1
          className={cn(
            "mt-3 text-xl font-bold leading-snug tracking-tight break-words text-slate-900 sm:text-2xl",
            deleted && "opacity-60",
          )}
        >
          {question.title}
        </h1>

        <div className="mt-3 flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs text-slate-500">
          <Avatar name={name} src={question.author?.avatarUrl} anonymous={anonymous} size="sm" />
          <span className="truncate font-medium text-slate-800">{name}</span>
          {question.isAnonymous && (
            <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700">
              匿名
            </span>
          )}
          {question.editedAt && (
            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-500">已编辑</span>
          )}
          <span title={formatDateTime(question.createdAt)} className="text-slate-400">
            · {formatRelativeTime(question.createdAt)}
          </span>
          <span className="inline-flex items-center gap-1 text-slate-400">
            · <EyeIcon size={12} /> {question.viewCount} 次浏览
          </span>
        </div>

        {/* 操作按钮栏 */}
        {!readonly && (isAuthor || canGovern) && (
          <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3.5">
            {isAuthor && !closed && (
              <Link
                href={`/q/${question.id}/edit`}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:border-indigo-200 hover:bg-indigo-50/50 hover:text-indigo-700"
              >
                <PencilIcon size={13} />
                编辑问题
              </Link>
            )}
            {canGovern && (
              <>
                <button
                  type="button"
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
                  onClick={() =>
                    void run(
                      () => pinQuestion(question.id, !question.pinnedAt),
                      question.pinnedAt ? "已取消置顶" : "已置顶该问题",
                    )
                  }
                >
                  <PinIcon size={13} />
                  {question.pinnedAt ? "取消置顶" : "置顶"}
                </button>
                <button
                  type="button"
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
                  onClick={() =>
                    void run(
                      () => hideQuestion(question.id, question.status !== "hidden"),
                      question.status === "hidden" ? "已取消隐藏" : "已隐藏该问题",
                    )
                  }
                >
                  {question.status === "hidden" ? <EyeIcon size={13} /> : <EyeOffIcon size={13} />}
                  {question.status === "hidden" ? "取消隐藏" : "隐藏"}
                </button>
              </>
            )}
            {!deleted &&
              !archived &&
              (isAuthor || teaching) &&
              (question.status === "open" || question.status === "answered" || question.status === "closed") && (
                <button
                  type="button"
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
                  onClick={() =>
                    void run(
                      () =>
                        updateQuestion(question.id, {
                          status: question.status === "closed" ? "open" : "closed",
                        }),
                      question.status === "closed" ? "已重新打开问题" : "已关闭问题",
                    )
                  }
                >
                  {question.status === "closed" ? <UnlockIcon size={13} /> : <LockIcon size={13} />}
                  {question.status === "closed" ? "重新打开" : "关闭问题"}
                </button>
              )}
            {canDeleteQuestion && (
              <button
                type="button"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-rose-200 bg-white px-3 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-50"
                onClick={() => setConfirmDeleteQuestion(true)}
              >
                <TrashIcon size={13} />
                删除问题
              </button>
            )}
          </div>
        )}

        {isAuthor && question.hasAcceptedAnswer && (
          <p className="mt-2.5 text-xs text-slate-500">
            问题已有采纳回答，仍可编辑标题与正文，但不能删除该问题或被采纳的回答。
          </p>
        )}
        {actionError && (
          <p className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700 break-words">
            {actionError}
          </p>
        )}

        {/* 问题正文与点赞 */}
        <div className="mt-5 flex min-w-0 items-start gap-3 sm:gap-4">
          <div className="flex w-11 shrink-0 flex-col items-center gap-1">
            <button
              type="button"
              aria-label={question.voted ? "取消点赞问题" : "点赞问题"}
              disabled={!user || readonly || isAuthor}
              title={isAuthor ? "不能给自己的问题点赞" : undefined}
              onClick={async () => {
                if (!user || readonly) return;
                setActionError(null);
                try {
                  const res = await voteQuestion(question.id, !question.voted);
                  setQuestion({ ...question, voted: res.data.voted, voteCount: res.data.voteCount });
                } catch (err) {
                  setActionError(errorMessage(err, stateHint));
                }
              }}
              className={cn(
                "flex h-10 w-10 items-center justify-center rounded-xl border transition-all disabled:cursor-not-allowed disabled:opacity-45",
                question.voted
                  ? "border-indigo-300 bg-indigo-50 text-indigo-700 shadow-2xs"
                  : "border-slate-200 bg-white text-slate-500 hover:border-indigo-200 hover:bg-indigo-50/40 hover:text-indigo-600",
              )}
            >
              <ThumbsUpIcon size={16} />
            </button>
            <span className="text-xs font-semibold text-slate-700">{question.voteCount}</span>
          </div>
          <div className="min-w-0 flex-1">
            <MarkdownViewer content={question.body ?? ""} attachments={question.attachments} />
          </div>
        </div>

        {/* 问题下的追问 */}
        <div className="mt-6 border-t border-slate-100 pt-4">
          <h2 className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-slate-800">
            <MessageSquareIcon size={15} className="text-slate-400" />
            问题追问
            <span className="text-xs font-normal text-slate-400">({qComments.length})</span>
          </h2>
          <CommentThread
            comments={qComments}
            moderation={commentModeration}
            canWrite={!cannotCreate}
            onReply={
              user && !cannotCreate
                ? async (parentId, body) => {
                    await createComment({ body, questionId: question.id, parentId });
                    const res = await listComments({
                      questionId: question.id,
                      includeDeleted: teaching,
                    });
                    setQComments(res.data);
                    toast.success("已发送追问");
                  }
                : undefined
            }
            onEdit={
              user && !cannotCreate
                ? async (cid, body) => {
                    await updateComment(cid, body);
                    await reload();
                    toast.success("已更新追问");
                  }
                : undefined
            }
            onDelete={
              user && !readonly
                ? async (cid) => {
                    await run(() => deleteComment(cid), "已删除追问");
                  }
                : undefined
            }
          />
        </div>
      </section>

      {/* 回答列表 */}
      <section className="mt-7">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold tracking-tight text-slate-900">
            {answers.length} 个回答
          </h2>
          {answers.length > 1 && (
            <div className="inline-flex rounded-xl bg-slate-200/60 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => {
                  setAnswerSort("createdAt");
                  void reload("createdAt");
                }}
                className={cn(
                  "h-8 rounded-lg px-3 font-medium transition-colors",
                  answerSort === "createdAt"
                    ? "bg-white text-indigo-700 shadow-2xs"
                    : "text-slate-600 hover:text-slate-900",
                )}
              >
                按时间
              </button>
              <button
                type="button"
                onClick={() => {
                  setAnswerSort("voteCount");
                  void reload("voteCount");
                }}
                className={cn(
                  "h-8 rounded-lg px-3 font-medium transition-colors",
                  answerSort === "voteCount"
                    ? "bg-white text-indigo-700 shadow-2xs"
                    : "text-slate-600 hover:text-slate-900",
                )}
              >
                按点赞
              </button>
            </div>
          )}
        </div>

        <div className="mt-3 space-y-3.5">
          {answers.length === 0 && (
            <div className="qa-card border-dashed px-6 py-10 text-center text-sm text-slate-400">
              还没有回答，欢迎在下方写下你的解答。
            </div>
          )}
          {answers.map((a) => (
            <AnswerItem
              key={a.id}
              answer={a}
              canAccept={canAccept && a.author?.id !== user?.id}
              canOfficial={!readonly && teaching}
              canEdit={!cannotCreate && a.author?.id === user?.id && !a.deletedAt}
              canDelete={!readonly && !teaching && a.author?.id === user?.id && !a.deletedAt}
              canWriteComments={!cannotCreate}
              onEdit={
                !cannotCreate && a.author?.id === user?.id
                  ? async (body) => {
                      await updateAnswer(a.id, body);
                      await reload();
                      toast.success("已更新回答");
                    }
                  : undefined
              }
              onDelete={
                !readonly && a.author?.id === user?.id
                  ? () => run(() => deleteAnswer(a.id), "已删除回答")
                  : undefined
              }
              moderation={
                teaching
                  ? {
                      archived: readonly,
                      notice: archived ? undefined : "问题已删除，请先恢复问题",
                      onHide: () => run(() => hideAnswer(a.id, true), "已隐藏回答"),
                      onUnhide: () => run(() => hideAnswer(a.id, false), "已取消隐藏"),
                      onRestore: () => run(() => restoreAnswer(a.id), "已恢复回答"),
                      onDelete: () => run(() => deleteAnswer(a.id), "已删除回答"),
                    }
                  : undefined
              }
              commentModeration={commentModeration}
              comments={aComments[a.id] ?? []}
              onVote={
                readonly
                  ? undefined
                  : async (voted) => {
                      setActionError(null);
                      try {
                        const res = await voteAnswer(a.id, voted);
                        setAnswers((prev) =>
                          prev.map((x) =>
                            x.id === a.id
                              ? { ...x, voted: res.data.voted, voteCount: res.data.voteCount }
                              : x,
                          ),
                        );
                      } catch (err) {
                        setActionError(errorMessage(err, stateHint));
                      }
                    }
              }
              onAccept={() =>
                run(
                  () => acceptAnswer(question.id, a.isAccepted ? null : a.id),
                  a.isAccepted ? "已取消采纳" : "已采纳该回答",
                )
              }
              onOfficial={
                !readonly && teaching
                  ? () =>
                      run(
                        () => setAnswerOfficial(a.id, !a.isOfficial),
                        a.isOfficial ? "已取消官方标识" : "已标为官方回答",
                      )
                  : undefined
              }
              onComment={
                user && !cannotCreate
                  ? async (parentId, body) => {
                      await createComment({ body, questionId: question.id, answerId: a.id, parentId });
                      const res = await listComments({
                        answerId: a.id,
                        includeDeleted: teaching,
                      });
                      setAComments((prev) => ({ ...prev, [a.id]: res.data }));
                      toast.success("已发送追问");
                    }
                  : undefined
              }
              onEditComment={
                user && !cannotCreate
                  ? async (cid, body) => {
                      await updateComment(cid, body);
                      await reload();
                      toast.success("已更新追问");
                    }
                  : undefined
              }
              onDeleteComment={
                user && !readonly
                  ? async (cid) => {
                      await run(() => deleteComment(cid), "已删除追问");
                    }
                  : undefined
              }
            />
          ))}
        </div>
      </section>

      {/* 写回答区域 */}
      <section className="qa-card mt-7 p-4 sm:p-6">
        <h2 className="text-base font-bold text-slate-900">写下你的回答</h2>
        {cannotCreate ? (
          <div className="mt-3">
            {archived ? (
              <ArchivedNotice />
            ) : draftCourse ? (
              <DraftNotice />
            ) : closed ? (
              <p className="text-sm text-slate-600">{QUESTION_CLOSED_NOTICE}</p>
            ) : (
              <p className="text-sm text-slate-500">该问题已删除，仅可恢复，不能回答。</p>
            )}
          </div>
        ) : user ? (
          <form
            className="mt-3.5 space-y-3"
            onSubmit={async (e) => {
              e.preventDefault();
              setError(null);
              if (!draft.trim() && !hasRichContent(draft)) return;
              const imageErr = rejectExternalImages(draft);
              if (imageErr) {
                setError(imageErr);
                return;
              }
              setSubmitting(true);
              try {
                await createAnswer(question.id, draft);
                autosave.clear();
                setDraft("");
                await reload();
                toast.success("回答已发布");
              } catch (err) {
                setError(errorMessage(err, stateHint));
              } finally {
                setSubmitting(false);
              }
            }}
          >
            {autosave.pending && (
              <DraftBanner
                draft={autosave.pending}
                onRestore={() => {
                  const d = autosave.acceptPending();
                  if (d) setDraft(d.body);
                }}
                onDiscard={() => autosave.discardPending()}
              />
            )}
            <MarkdownEditor
              value={draft}
              onChange={setDraft}
              height={260}
              placeholder="用 Markdown、代码块与 LaTeX 公式清晰作答，支持粘贴或上传图片"
            />
            {error && (
              <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700 break-words">
                {error}
              </p>
            )}
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submitting || (!draft.trim() && !hasRichContent(draft))}
                className="inline-flex h-11 items-center rounded-xl bg-indigo-600 px-6 text-sm font-medium text-white shadow-xs transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting ? "提交中…" : "提交回答"}
              </button>
            </div>
          </form>
        ) : (
          <p className="mt-3 text-sm text-slate-500">
            <Link href="/login" className="font-medium text-indigo-600 hover:underline">
              登录
            </Link>
            后即可参与回答与追问。
          </p>
        )}
      </section>

      <ConfirmDialog
        open={confirmDeleteQuestion}
        title="删除问题"
        message="确认删除该问题吗？删除后学生将无法访问，本课老师仍可在治理列表恢复。"
        confirmLabel="确认删除"
        onCancel={() => setConfirmDeleteQuestion(false)}
        onConfirm={() => {
          setConfirmDeleteQuestion(false);
          void run(async () => {
            await deleteQuestion(question.id);
            toast.success("已删除问题");
            router.push("/");
          });
        }}
      />
    </div>
  );
}
