"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import type { Course } from "@/lib/types";
import {
  hideAnswer,
  hideComment,
  hideQuestion,
  listCourseModeration,
  listCourses,
  pinQuestion,
  restoreAnswer,
  restoreComment,
  restoreQuestion,
  type CourseModerationContent,
  type ModerationAnswer,
  type ModerationComment,
} from "@/lib/api";
import { RoleGuard } from "@/components/RoleGuard";
import { QuestionCard } from "@/components/QuestionCard";
import { ArchivedNotice } from "@/components/ArchivedNotice";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { MarkdownViewer } from "@/components/MarkdownViewer";
import { ChevronLeftIcon, ShieldIcon } from "@/components/Icons";
import { useToast } from "@/context/ToastContext";
import {
  authorLabel,
  COURSE_ARCHIVED_NOTICE,
  errorMessage,
  formatRelativeTime,
  isArchivedCourse,
  isTeachingRole,
} from "@/lib/utils";

export function TeacherModerationPage() {
  return (
    <RoleGuard roles={["teacher"]} hint="仅任课老师可进行内容治理。">
      <Moderation />
    </RoleGuard>
  );
}

const btn =
  "inline-flex h-9 items-center rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40";

function Moderation() {
  const toast = useToast();
  const [courses, setCourses] = useState<Course[]>([]);
  const [courseId, setCourseId] = useState("");
  const [content, setContent] = useState<CourseModerationContent>({
    questions: [],
    answers: [],
    comments: [],
  });
  const [error, setError] = useState<string | null>(null);
  const [confirmAnswer, setConfirmAnswer] = useState<ModerationAnswer | null>(null);

  useEffect(() => {
    void listCourses().then((res) => {
      const taught = res.data.filter((c) => isTeachingRole(c.myRole));
      setCourses(taught);
      if (taught[0]) setCourseId(taught[0].id);
    });
  }, []);

  const reload = useCallback(async (cid: string) => {
    if (!cid) return;
    setError(null);
    try {
      setContent(await listCourseModeration(cid));
    } catch (e) {
      setError(errorMessage(e));
    }
  }, []);

  useEffect(() => {
    if (!courseId) return;
    let cancelled = false;
    listCourseModeration(courseId)
      .then((next) => {
        if (cancelled) return;
        setContent(next);
        setError(null);
      })
      .catch((e: Error) => {
        if (!cancelled) setError(errorMessage(e));
      });
    return () => {
      cancelled = true;
    };
  }, [courseId]);

  const current = courses.find((c) => c.id === courseId);
  const archived = isArchivedCourse(current);
  const act = async (fn: () => Promise<unknown>, msg?: string) => {
    setError(null);
    try {
      await fn();
      await reload(courseId);
      if (msg) toast.success(msg);
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  const empty =
    content.questions.length + content.answers.length + content.comments.length === 0;

  return (
    <div className="mx-auto w-full max-w-4xl min-w-0 px-4 py-6 sm:px-5">
      <Link
        href="/teacher"
        className="inline-flex h-9 items-center gap-1 rounded-lg px-2 text-xs font-medium text-slate-500 hover:bg-white hover:text-indigo-700"
      >
        <ChevronLeftIcon size={15} />
        返回老师工作台
      </Link>

      <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-slate-900">
            <ShieldIcon size={22} className="text-indigo-600" />
            内容治理
          </h1>
          <p className="mt-1 text-sm text-slate-500">集中查看并恢复或取消隐藏课程内的问题、回答与追问。</p>
        </div>
        <select
          value={courseId}
          onChange={(e) => setCourseId(e.target.value)}
          className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 shadow-2xs sm:w-64"
        >
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.status === "archived" ? `${c.name}（已归档）` : c.name}
            </option>
          ))}
        </select>
      </div>

      {archived && (
        <div className="mt-4">
          <ArchivedNotice />
        </div>
      )}
      {error && (
        <p className="mt-4 break-words rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </p>
      )}
      {empty && (
        <div className="qa-card mt-5 border-dashed px-6 py-14 text-center text-sm text-slate-500">
          该课程暂无隐藏、软删或置顶内容。
        </div>
      )}

      {content.questions.length > 0 && (
        <section className="mt-6" aria-label="问题">
          <h2 className="text-base font-bold text-slate-900">
            问题 ({content.questions.length})
          </h2>
          <div className="mt-3 space-y-3">
            {content.questions.map((q) => (
              <div key={q.id} className="space-y-2">
                <QuestionCard question={q} />
                <div className="flex flex-wrap items-center gap-2 pl-1">
                  {q.deletedAt && (
                    <button
                      type="button"
                      className={btn}
                      disabled={archived}
                      onClick={() => void act(() => restoreQuestion(q.id), "已恢复问题")}
                    >
                      恢复
                    </button>
                  )}
                  {!q.deletedAt && q.status === "hidden" && (
                    <button
                      type="button"
                      className={btn}
                      disabled={archived}
                      onClick={() => void act(() => hideQuestion(q.id, false), "已取消隐藏")}
                    >
                      取消隐藏
                    </button>
                  )}
                  {!q.deletedAt && q.pinnedAt && (
                    <button
                      type="button"
                      className={btn}
                      disabled={archived}
                      onClick={() => void act(() => pinQuestion(q.id, false), "已取消置顶")}
                    >
                      取消置顶
                    </button>
                  )}
                  {q.status !== "hidden" && !q.deletedAt && (
                    <button
                      type="button"
                      className={btn}
                      disabled={archived}
                      onClick={() => void act(() => hideQuestion(q.id, true), "已隐藏问题")}
                    >
                      隐藏
                    </button>
                  )}
                  {q.deletedAt && q.status === "hidden" && (
                    <span className="text-xs text-slate-400">恢复后仍为隐藏，可再取消隐藏</span>
                  )}
                  {archived && <span className="text-xs text-slate-400">{COURSE_ARCHIVED_NOTICE}</span>}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {content.answers.length > 0 && (
        <section className="mt-8" aria-label="回答">
          <h2 className="text-base font-bold text-slate-900">回答 ({content.answers.length})</h2>
          <ul className="mt-3 space-y-3">
            {content.answers.map((a) => (
              <li
                key={a.id}
                className="qa-card space-y-2.5 bg-slate-50/70 p-4"
                data-testid="moderation-answer"
              >
                <ItemHeader
                  kind="回答"
                  questionId={a.questionId}
                  questionTitle={a.questionTitle}
                  author={authorLabel(a.author)}
                  createdAt={a.createdAt}
                  hidden={!!a.hiddenAt}
                  deleted={!!a.deletedAt}
                />
                <div className="opacity-75">
                  <MarkdownViewer content={a.body} attachments={a.attachments} />
                </div>
                <div className="flex flex-wrap items-center gap-2 border-t border-slate-200/60 pt-2.5">
                  {a.deletedAt && (
                    <button
                      type="button"
                      className={btn}
                      disabled={archived}
                      onClick={() => void act(() => restoreAnswer(a.id), "已恢复回答")}
                    >
                      恢复
                    </button>
                  )}
                  {a.hiddenAt && (
                    <button
                      type="button"
                      className={btn}
                      disabled={archived}
                      onClick={() => void act(() => hideAnswer(a.id, false), "已取消隐藏")}
                    >
                      取消隐藏
                    </button>
                  )}
                  {!a.hiddenAt && !a.deletedAt && (
                    <button
                      type="button"
                      className={btn}
                      disabled={archived}
                      onClick={() =>
                        a.isAccepted
                          ? setConfirmAnswer(a)
                          : void act(() => hideAnswer(a.id, true), "已隐藏回答")
                      }
                    >
                      隐藏
                    </button>
                  )}
                  {archived && <span className="text-xs text-slate-400">{COURSE_ARCHIVED_NOTICE}</span>}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {content.comments.length > 0 && (
        <section className="mt-8" aria-label="追问">
          <h2 className="text-base font-bold text-slate-900">追问 ({content.comments.length})</h2>
          <ul className="mt-3 space-y-3">
            {content.comments.map((c) => (
              <CommentRow key={c.id} c={c} archived={archived} act={act} />
            ))}
          </ul>
        </section>
      )}

      <ConfirmDialog
        open={!!confirmAnswer}
        title="隐藏已采纳回答"
        message="隐藏后将取消采纳，确认隐藏吗？"
        confirmLabel="确认隐藏"
        onCancel={() => setConfirmAnswer(null)}
        onConfirm={() => {
          const a = confirmAnswer;
          setConfirmAnswer(null);
          if (a) void act(() => hideAnswer(a.id, true), "已隐藏回答");
        }}
      />
    </div>
  );
}

function CommentRow({
  c,
  archived,
  act,
}: {
  c: ModerationComment;
  archived: boolean;
  act: (fn: () => Promise<unknown>, msg?: string) => Promise<void>;
}) {
  return (
    <li className="qa-card space-y-2.5 bg-slate-50/70 p-4" data-testid="moderation-comment">
      <ItemHeader
        kind="追问"
        questionId={c.questionId}
        questionTitle={c.questionTitle}
        author={authorLabel(c.author)}
        createdAt={c.createdAt}
        hidden={!!c.hiddenAt}
        deleted={!!c.deletedAt}
      />
      <div className="opacity-75">
        <MarkdownViewer content={c.body ?? ""} attachments={c.attachments} className="text-sm" />
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t border-slate-200/60 pt-2.5">
        {c.deletedAt && (
          <button
            type="button"
            className={btn}
            disabled={archived}
            onClick={() => void act(() => restoreComment(c.id), "已恢复追问")}
          >
            恢复
          </button>
        )}
        {c.hiddenAt && (
          <button
            type="button"
            className={btn}
            disabled={archived}
            onClick={() => void act(() => hideComment(c.id, false), "已取消隐藏")}
          >
            取消隐藏
          </button>
        )}
        {!c.hiddenAt && !c.deletedAt && (
          <button
            type="button"
            className={btn}
            disabled={archived}
            onClick={() => void act(() => hideComment(c.id, true), "已隐藏追问")}
          >
            隐藏
          </button>
        )}
        {archived && <span className="text-xs text-slate-400">{COURSE_ARCHIVED_NOTICE}</span>}
      </div>
    </li>
  );
}

function ItemHeader({
  kind,
  questionId,
  questionTitle,
  author,
  createdAt,
  hidden,
  deleted,
}: {
  kind: string;
  questionId: string;
  questionTitle: string;
  author: string;
  createdAt: string;
  hidden: boolean;
  deleted: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
      <span className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 font-medium text-slate-700">
        {kind}
      </span>
      {hidden && (
        <span className="rounded-full bg-slate-200 px-2.5 py-0.5 font-medium text-slate-600">
          已隐藏
        </span>
      )}
      {deleted && (
        <span className="rounded-full bg-rose-50 px-2.5 py-0.5 font-medium text-rose-700">
          已删除
        </span>
      )}
      <span className="font-medium text-slate-700">{author}</span>
      <span>· {formatRelativeTime(createdAt)}</span>
      <Link href={`/q/${questionId}`} className="min-w-0 truncate text-indigo-600 hover:underline">
        所属问题：{questionTitle}
      </Link>
    </div>
  );
}
