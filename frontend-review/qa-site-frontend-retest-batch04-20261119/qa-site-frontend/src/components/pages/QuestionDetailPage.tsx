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
  CheckCircleIcon,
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
          <h1 className="ui-page-title">未找到该问题</h1>
          <p className="mt-2 text-sm text-slate-500">{error ?? "问题不存在，或你没有查看权限。"}</p>
          <div className="mt-6 flex justify-center">
            <Link
              href="/"
              className="ui-btn ui-btn-primary"
            >
              <ChevronLeftIcon size={15} />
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
  const acceptedAnswer = answers.find((a) => a.isAccepted && !a.hiddenAt && !a.deletedAt);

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
    <div className="mx-auto w-full max-w-3xl min-w-0 px-4 pt-4 sm:px-6 sm:pt-6">
      <Link
        href="/"
        className="-ml-2 inline-flex h-8 items-center gap-1 rounded-md px-2 text-[13px] text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
      >
        <ChevronLeftIcon size={15} />
        问题列表
      </Link>

      {/* 状态提示条 */}
      <div className="mt-2 space-y-2 empty:hidden">
        {archived && <ArchivedNotice />}
        {draftCourse && !archived && <DraftNotice />}
        {closed && !archived && !draftCourse && !deleted && (
          <div role="status" className="ui-notice">
            <LockIcon size={15} className="mt-0.5 shrink-0 text-slate-500" />
            <span>{QUESTION_CLOSED_NOTICE}</span>
          </div>
        )}
        {question.status === "hidden" && !archived && !deleted && (isAuthor || teaching) && (
          <div role="status" className="ui-notice ui-notice-danger">
            <EyeOffIcon size={15} className="mt-0.5 shrink-0" />
            <span>当前问题已隐藏。请先取消隐藏，再关闭或重新打开问题。</span>
          </div>
        )}
        {deleted && (
          <div
            className="ui-notice ui-notice-danger flex-wrap items-center"
            data-testid="deleted-banner"
          >
            <TrashIcon size={15} className="shrink-0" />
            <span>
              <strong className="font-semibold">已删除</strong>：该问题已被删除，仅本课老师可见。
            </span>
            {teaching && (
              <button
                type="button"
                disabled={archived}
                className="ui-btn ui-btn-secondary ui-btn-sm ml-auto"
                onClick={() => void run(() => restoreQuestion(question.id), "已恢复问题")}
              >
                <RotateCcwIcon size={13} />
                恢复问题
              </button>
            )}
          </div>
        )}
      </div>

      {/* 问题 */}
      <article className="qa-card mt-3 px-4 py-5 sm:px-7 sm:py-6" aria-labelledby="question-title">
        <h1
          id="question-title"
          className={cn(
            "text-xl font-semibold leading-snug tracking-tight break-words text-slate-900 sm:text-[1.5rem]",
            deleted && "opacity-60",
          )}
        >
          {question.pinnedAt && (
            <>
              <PinIcon size={16} className="mr-1.5 inline-block -translate-y-0.5 text-slate-400" />
              <span className="sr-only">置顶：</span>
            </>
          )}
          {question.title}
        </h1>

        <div className="mt-2.5 flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px] text-slate-500">
          <StatusBadge status={question.status} accepted={question.hasAcceptedAnswer} />
          {question.courseName && (
            <span className="min-w-0 truncate text-slate-600">
              {question.courseName}
              <span className="text-slate-400"> · {question.className ?? "未分班"}</span>
            </span>
          )}
          {question.tags.map((tag) => (
            <span key={tag.id}>#{tag.name}</span>
          ))}
        </div>

        <div className="mt-3 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 border-b border-[var(--divider)] pb-4 text-[13px] text-slate-500">
          <Avatar name={name} src={question.author?.avatarUrl} anonymous={anonymous} size="sm" />
          <span className="truncate font-medium text-slate-700">{name}</span>
          {question.isAnonymous && <span className="text-amber-700">匿名提问</span>}
          <span title={formatDateTime(question.createdAt)}>· {formatRelativeTime(question.createdAt)}</span>
          {question.editedAt && <span>· 已编辑</span>}
          <span className="inline-flex items-center gap-1">
            · <EyeIcon size={12} /> {question.viewCount} 次浏览
          </span>
        </div>

        {/* 操作按钮栏 */}
        {!readonly && (isAuthor || canGovern) && (
          <div className="mt-3 flex flex-wrap gap-1.5" role="toolbar" aria-label="问题操作">
            {isAuthor && !closed && (
              <Link
                href={`/q/${question.id}/edit`}
                className="ui-btn ui-btn-secondary ui-btn-sm"
              >
                <PencilIcon size={13} />
                编辑问题
              </Link>
            )}
            {canGovern && (
              <>
                <button
                  type="button"
                  className="ui-btn ui-btn-secondary ui-btn-sm"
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
                  className="ui-btn ui-btn-secondary ui-btn-sm"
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
                  className="ui-btn ui-btn-secondary ui-btn-sm"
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
                className="ui-btn ui-btn-danger ui-btn-sm"
                onClick={() => setConfirmDeleteQuestion(true)}
              >
                <TrashIcon size={13} />
                删除问题
              </button>
            )}
          </div>
        )}

        {isAuthor && question.hasAcceptedAnswer && (
          <p className="mt-2 text-xs text-slate-500">
            问题已有采纳回答，仍可编辑标题与正文，但不能删除该问题或被采纳的回答。
          </p>
        )}
        {actionError && (
          <p role="alert" className="ui-notice ui-notice-danger mt-3 break-words">
            {actionError}
          </p>
        )}

        {/* 问题正文与点赞 */}
        <div className="mt-5 flex min-w-0 items-start gap-3 sm:gap-5">
          <div className="flex w-9 shrink-0 flex-col items-center gap-1 pt-0.5">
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
                "flex h-9 w-9 items-center justify-center rounded-lg border transition-colors disabled:cursor-not-allowed disabled:opacity-45",
                question.voted
                  ? "border-indigo-200 bg-indigo-50 text-indigo-700"
                  : "border-[var(--border)] bg-white text-slate-500 hover:border-slate-300 hover:text-slate-900",
              )}
            >
              <ThumbsUpIcon size={16} />
            </button>
            <span className="text-xs font-medium tabular-nums text-slate-600" aria-label={`${question.voteCount} 个赞`}>
              {question.voteCount}
            </span>
          </div>
          <div className="min-w-0 flex-1">
            <MarkdownViewer content={question.body ?? ""} attachments={question.attachments} />
          </div>
        </div>

        {/* 问题下的追问 */}
        <div className="mt-6 border-t border-[var(--divider)] pt-4">
          <h2 className="mb-2.5 flex items-center gap-1.5 text-[13px] font-semibold text-slate-700">
            <MessageSquareIcon size={14} className="text-slate-400" />
            追问
            <span className="font-normal tabular-nums text-slate-400">{qComments.length}</span>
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
      </article>

      {/* 回答 */}
      <section className="mt-8" aria-labelledby="answers-title">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-[var(--border)] pb-2.5">
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
            <h2 id="answers-title" className="ui-section-title">
              {answers.length} 个回答
            </h2>
            {acceptedAnswer && (
              <a
                href={`#answer-${acceptedAnswer.id}`}
                className="inline-flex items-center gap-1 rounded-sm text-[13px] font-medium text-emerald-700 hover:underline"
              >
                <CheckCircleIcon size={13} />
                查看采纳回答
              </a>
            )}
            {!cannotCreate && user && (
              <a href="#write-answer" className="rounded-sm text-[13px] text-slate-500 hover:text-indigo-700 hover:underline">
                写回答
              </a>
            )}
          </div>
          {answers.length > 1 && (
            <div className="ui-segment" role="group" aria-label="回答排序">
              <button
                type="button"
                aria-pressed={answerSort === "createdAt"}
                onClick={() => {
                  setAnswerSort("createdAt");
                  void reload("createdAt");
                }}
              >
                按时间
              </button>
              <button
                type="button"
                aria-pressed={answerSort === "voteCount"}
                onClick={() => {
                  setAnswerSort("voteCount");
                  void reload("voteCount");
                }}
              >
                按点赞
              </button>
            </div>
          )}
        </div>

        <div className="mt-4 space-y-3">
          {answers.length === 0 && (
            <div className="rounded-xl border border-dashed border-slate-300 px-6 py-10 text-center text-sm text-slate-500">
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
      <section id="write-answer" className="mt-8 scroll-mt-20" aria-labelledby="write-answer-title">
        <h2 id="write-answer-title" className="ui-section-title border-b border-[var(--border)] pb-2.5">
          写回答
        </h2>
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
            className="mt-4 space-y-3"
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
              <p role="alert" className="ui-notice ui-notice-danger break-words">
                {error}
              </p>
            )}
            <div className="flex items-center justify-between gap-3">
              <p className="hidden text-xs text-slate-400 sm:block">支持 Markdown、代码块与 LaTeX 公式，草稿自动保存在本机</p>
              <button
                type="submit"
                disabled={submitting || (!draft.trim() && !hasRichContent(draft))}
                className="ui-btn ui-btn-primary h-10 px-5"
              >
                {submitting ? "提交中…" : "提交回答"}
              </button>
            </div>
          </form>
        ) : (
          <p className="mt-4 text-sm text-slate-500">
            <Link href="/login" className="font-medium text-indigo-700 hover:underline">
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
