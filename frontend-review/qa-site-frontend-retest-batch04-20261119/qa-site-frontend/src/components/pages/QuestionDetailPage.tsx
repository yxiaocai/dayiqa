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
  restoreQuestion,
  restoreComment,
  setAnswerOfficial,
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
import { useAuth } from "@/context/AuthContext";
import { useDraftAutosave } from "@/hooks/useDraftAutosave";
import { ArchivedNotice, DraftNotice } from "@/components/ArchivedNotice";
import {
  authorLabel,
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
  rejectExternalImages,
  QUESTION_CLOSED_NOTICE,
  cn,
} from "@/lib/utils";

export function QuestionDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const router = useRouter();
  const { user } = useAuth();
  const [question, setQuestion] = useState<Question | null>(null);
  const [course, setCourse] = useState<Course | null>(null);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [qComments, setQComments] = useState<Comment[]>([]);
  const [aComments, setAComments] = useState<Record<string, Comment[]>>({});
  const [error, setError] = useState<string | null>(null);
  // 首次加载完成的问题 id；与当前 id 不一致即「加载中」（由 id 推导，不在 effect 里同步 setState）
  const [settledId, setSettledId] = useState<string | null>(null);
  const loading = settledId !== id;
  const [draft, setDraft] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const autosave = useDraftAutosave(user?.id, `answer:${id}`, { body: draft });

  // 只拉数据，不 setState；初次加载与操作后刷新共用
  const fetchAll = useCallback(async () => {
    const q = await getQuestion(id);
    let course: Course | null = null;
    try {
      course = (await getCourse(q.data.courseId)).data;
    } catch {
      course = null;
    }
    // 本课老师带 includeDeleted=true，可看到软删内容并恢复（规则 v1.0.7 第 10 条）；学生不传（传了会 403）
    const includeDeleted = course?.myRole === "owner" || course?.myRole === "teacher";
    const [a, c] = await Promise.all([
      listAnswers(id, "createdAt", { includeDeleted }),
      listComments({ questionId: id, includeDeleted }),
    ]);
    const map: Record<string, Comment[]> = {};
    await Promise.all(
      a.data.map(async (ans) => {
        const res = await listComments({ answerId: ans.id, includeDeleted });
        map[ans.id] = res.data;
      }),
    );
    return { question: q.data, course, answers: a.data, qComments: c.data, aComments: map };
  }, [id]);

  const apply = useCallback((d: Awaited<ReturnType<typeof fetchAll>>) => {
    setQuestion(d.question);
    setCourse(d.course);
    setAnswers(d.answers);
    setQComments(d.qComments);
    setAComments(d.aComments);
  }, []);

  const reload = useCallback(async () => {
    apply(await fetchAll());
  }, [apply, fetchAll]);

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
    return <div className="mx-auto max-w-3xl px-4 py-16 text-sm text-slate-400">加载中…</div>;
  }
  if (!question) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <h1 className="text-xl font-semibold text-slate-900">未找到该问题</h1>
        <p className="mt-2 text-sm text-slate-500">{error ?? "问题不存在，或你没有查看权限。"}</p>
        <div className="mt-6 flex justify-center gap-4 text-sm">
          <Link href="/" className="inline-flex h-11 items-center text-indigo-600">
            返回列表
          </Link>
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
  // 已软删的问题（只有本课老师能打开）：前台所有写操作都会 404，唯一放行的是老师「恢复」（规则 v1.0.7 第 9 条）
  const deleted = !!question.deletedAt;
  const readonly = archived || deleted; // 归档或已软删：治理与点赞等写操作控件禁用
  // 草稿课程、已关闭问题不能新建回答/追问；已关闭问题仍可采纳（规则第 15 条）
  const cannotCreate = readonly || draftCourse || closed;
  const canAccept = !archived && !deleted && (isAuthor || teaching);
  const canGovern = !archived && !deleted && teaching;
  const stateHint = invalidStateMessage({ course, question });

  const run = async (fn: () => Promise<unknown>) => {
    setActionError(null);
    try {
      await fn();
      await reload();
    } catch (err) {
      setActionError(errorMessage(err, stateHint));
    }
  };

  // 本课老师对回答/追问的隐藏、取消隐藏、恢复（规则 v1.0.7 第 6 条）；归档时菜单禁用
  const commentModeration: CommentModeration | undefined = teaching
    ? {
        archived: readonly,
        notice: archived ? undefined : "问题已删除，请先恢复问题",
        onHide: (cid) => run(() => hideComment(cid, true)),
        onUnhide: (cid) => run(() => hideComment(cid, false)),
        onRestore: (cid) => run(() => restoreComment(cid)),
      }
    : undefined;

  return (
    <div className="mx-auto w-full max-w-3xl min-w-0 px-4 py-6">
      <Link href="/" className="inline-flex h-11 items-center text-xs text-slate-500">
        ← 返回列表
      </Link>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {question.pinnedAt && (
          <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700">置顶</span>
        )}
        <StatusBadge status={question.status} accepted={question.hasAcceptedAnswer} />
        {question.courseName && (
          <span className="max-w-full truncate rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
            {question.courseName}
            {question.className ? ` · ${question.className}` : " · 未分班"}
          </span>
        )}
        {question.tags.map((tag) => (
          <span key={tag.id} className="rounded-md bg-indigo-50 px-1.5 py-0.5 text-xs text-indigo-700">
            {tag.name}
          </span>
        ))}
      </div>
      {archived && <div className="mt-3"><ArchivedNotice /></div>}
      {draftCourse && !archived && <div className="mt-3"><DraftNotice /></div>}
      {closed && !archived && !draftCourse && !deleted && (
        <p className="mt-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">{QUESTION_CLOSED_NOTICE}</p>
      )}
      {question.status === "hidden" && !archived && !deleted && (isAuthor || teaching) && (
        <p className="mt-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">请先取消隐藏，再关闭或重新打开问题。</p>
      )}
      {deleted && (
        <div className="mt-3 flex flex-wrap items-center gap-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2" data-testid="deleted-banner">
          <span className="rounded-full bg-rose-100 px-2 py-0.5 text-xs font-medium text-rose-700">已删除</span>
          <span className="text-sm text-rose-800">该问题已被删除，仅本课老师可见。</span>
          {teaching && (
            <button
              type="button"
              disabled={archived}
              className="inline-flex h-11 items-center rounded-lg border border-rose-300 bg-white px-3 text-sm text-rose-700 disabled:opacity-40"
              onClick={() => void run(() => restoreQuestion(question.id))}
            >
              恢复
            </button>
          )}
        </div>
      )}
      <h1 className={cn("mt-3 text-2xl font-semibold leading-snug break-words text-slate-900", deleted && "opacity-60")}>{question.title}</h1>
      <div className="mt-3 flex min-w-0 flex-wrap items-center gap-2 text-xs text-slate-500">
        <Avatar name={name} src={question.author?.avatarUrl} anonymous={anonymous} size="sm" />
        <span className="truncate">{name}</span>
        {question.isAnonymous && <span className="text-amber-700">匿名</span>}
        {question.editedAt && <span className="text-slate-400">已编辑</span>}
        <span title={formatDateTime(question.createdAt)}>· {formatRelativeTime(question.createdAt)}</span>
        <span>· {question.viewCount} 次浏览</span>
      </div>

      {!readonly && (isAuthor || canGovern) && (
        <div className="mt-3 flex flex-wrap gap-2">
          {isAuthor && (
            <Link href={`/q/${question.id}/edit`} className="inline-flex h-11 items-center rounded-lg border border-slate-300 px-3 text-sm">
              编辑问题
            </Link>
          )}
          {canGovern && (
            <>
              <button type="button" className="inline-flex h-11 items-center rounded-lg border px-3 text-sm" onClick={() => void run(() => pinQuestion(question.id, !question.pinnedAt))}>
                {question.pinnedAt ? "取消置顶" : "置顶"}
              </button>
              <button type="button" className="inline-flex h-11 items-center rounded-lg border px-3 text-sm" onClick={() => void run(() => hideQuestion(question.id, question.status !== "hidden"))}>
                {question.status === "hidden" ? "取消隐藏" : "隐藏"}
              </button>
            </>
          )}
          {!deleted && !archived && (isAuthor || teaching) && (question.status === "open" || question.status === "answered" || question.status === "closed") && (
            <button
              type="button"
              className="inline-flex h-11 items-center rounded-lg border px-3 text-sm"
              onClick={() => void run(() => updateQuestion(question.id, { status: question.status === "closed" ? "open" : "closed" }))}
            >
              {question.status === "closed" ? "重新打开" : "关闭问题"}
            </button>
          )}
          {canGovern && !question.hasAcceptedAnswer && (
            <button
              type="button"
              className="inline-flex h-11 items-center rounded-lg border border-rose-200 px-3 text-sm text-rose-700"
              onClick={() => void run(async () => { await deleteQuestion(question.id); router.push("/"); })}
            >
              删除问题
            </button>
          )}
        </div>
      )}
      {isAuthor && question.hasAcceptedAnswer && (
        <p className="mt-2 text-xs text-slate-500">问题已被采纳，仍可编辑标题与正文，但不能删除该问题或被采纳的回答。</p>
      )}
      {actionError && <p className="mt-2 break-words text-sm text-rose-600">{actionError}</p>}

      <div className="mt-5 flex min-w-0 gap-3">
        <div className="flex w-11 shrink-0 flex-col items-center gap-1">
          <button
            type="button"
            aria-label="点赞问题"
            disabled={!user || readonly}
            onClick={async () => {
              if (!user || readonly) return;
              const res = await voteQuestion(question.id, !question.voted);
              setQuestion({ ...question, voted: res.data.voted, voteCount: res.data.voteCount });
            }}
            className={cn(
              "flex h-11 w-11 items-center justify-center rounded-lg border text-sm font-semibold",
              question.voted ? "border-indigo-300 bg-indigo-50 text-indigo-700" : "border-slate-200 text-slate-600",
            )}
          >
            ▲
          </button>
          <span className="text-sm font-medium">{question.voteCount}</span>
        </div>
        <div className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
          <MarkdownViewer content={question.body ?? ""} attachments={question.attachments} />
        </div>
      </div>

      <section className="mt-8">
        <h2 className="text-lg font-semibold text-slate-900">追问</h2>
        <div className="mt-3">
          <CommentThread
            comments={qComments}
            moderation={commentModeration}
            onReply={
              user && !cannotCreate
                ? async (parentId, body) => {
                    await createComment({ body, questionId: question.id, parentId });
                    const res = await listComments({ questionId: question.id });
                    setQComments(res.data);
                  }
                : undefined
            }
          />
        </div>
      </section>

      <section className="mt-10">
        <h2 className="text-lg font-semibold text-slate-900">{answers.length} 个回答</h2>
        <div className="mt-3 space-y-3">
          {answers.length === 0 && <p className="text-sm text-slate-400">还没有回答，来写第一个吧。</p>}
          {answers.map((a) => (
            <AnswerItem
              key={a.id}
              answer={a}
              canAccept={canAccept && a.author?.id !== user?.id}
              canOfficial={!readonly && teaching}
              canDelete={!readonly && !teaching && a.author?.id === user?.id && !a.deletedAt}
              onDelete={!readonly && a.author?.id === user?.id ? () => run(async () => { await deleteAnswer(a.id); await reload(); }) : undefined}
              moderation={
                teaching
                  ? {
                      archived: readonly,
                      notice: archived ? undefined : "问题已删除，请先恢复问题",
                      onHide: () => run(() => hideAnswer(a.id, true)),
                      onUnhide: () => run(() => hideAnswer(a.id, false)),
                      onRestore: () => run(() => restoreAnswer(a.id)),
                      onDelete: () => run(async () => { await deleteAnswer(a.id); await reload(); }),
                    }
                  : undefined
              }
              commentModeration={commentModeration}
              comments={aComments[a.id] ?? []}
              onVote={readonly ? undefined : async (voted) => {
                const res = await voteAnswer(a.id, voted);
                setAnswers((prev) => prev.map((x) => (x.id === a.id ? { ...x, voted: res.data.voted, voteCount: res.data.voteCount } : x)));
              }}
              onAccept={async () => {
                await acceptAnswer(question.id, a.isAccepted ? null : a.id);
                await reload();
              }}
              onOfficial={
                !readonly && teaching
                  ? async () => {
                      await setAnswerOfficial(a.id, !a.isOfficial);
                      await reload();
                    }
                  : undefined
              }
              onComment={
                user && !cannotCreate
                  ? async (parentId, body) => {
                      await createComment({ body, questionId: question.id, answerId: a.id, parentId });
                      const res = await listComments({ answerId: a.id });
                      setAComments((prev) => ({ ...prev, [a.id]: res.data }));
                    }
                  : undefined
              }
            />
          ))}
        </div>
      </section>

      <section className="mt-10">
        <h2 className="text-lg font-semibold text-slate-900">写下你的回答</h2>
        {cannotCreate ? (
          <div className="mt-3">
            {archived ? <ArchivedNotice /> : draftCourse ? <DraftNotice /> : closed ? <p className="text-sm text-slate-600">{QUESTION_CLOSED_NOTICE}</p> : <p className="text-sm text-slate-500">该问题已删除，仅可恢复，不能回答。</p>}
          </div>
        ) : user ? (
          <form
            className="mt-3 space-y-3"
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
            <MarkdownEditor value={draft} onChange={setDraft} height={280} placeholder="用 Markdown 与公式作答，可粘贴图片" />
            {error && <p className="break-words text-sm text-rose-600">{error}</p>}
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={submitting || (!draft.trim() && !hasRichContent(draft))}
                className="h-11 rounded-lg bg-indigo-600 px-5 text-sm font-medium text-white disabled:opacity-50"
              >
                {submitting ? "提交中…" : "提交回答"}
              </button>
            </div>
          </form>
        ) : (
          <p className="mt-3 text-sm text-slate-500">
            <Link href="/login" className="text-indigo-600">
              登录
            </Link>
            后即可回答与追问。
          </p>
        )}
      </section>
    </div>
  );
}
