"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import type { ClassGroup, Course, Question } from "@/lib/types";
import { getCourse, getQuestion, listClasses, updateQuestion } from "@/lib/api";
import { ArchivedNotice } from "@/components/ArchivedNotice";
import { CourseSelector } from "@/components/CourseSelector";
import { DraftBanner } from "@/components/DraftBanner";
import { MarkdownEditor } from "@/components/MarkdownEditor";
import { RoleGuard } from "@/components/RoleGuard";
import { DetailPageSkeleton } from "@/components/Skeleton";
import { AlertTriangleIcon, ChevronLeftIcon } from "@/components/Icons";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { useDraftAutosave } from "@/hooks/useDraftAutosave";
import {
  cn,
  errorMessage,
  hasRichContent,
  isArchivedCourse,
  rejectExternalImages,
  titleLength,
} from "@/lib/utils";

export function EditQuestionPage() {
  return (
    <RoleGuard roles={["student", "teacher", "admin"]} hint="登录后才能编辑问题。">
      <EditForm />
    </RoleGuard>
  );
}

function EditForm() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const router = useRouter();
  const toast = useToast();
  const [question, setQuestion] = useState<Question | null>(null);
  const [course, setCourse] = useState<Course | null>(null);
  const [classes, setClasses] = useState<ClassGroup[]>([]);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [classId, setClassId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [loading, setLoading] = useState(true);

  const draft = useDraftAutosave(user?.id, `edit:${id}`, {
    title,
    body,
    classId: classId || null,
  });

  useEffect(() => {
    void getQuestion(id)
      .then((res) => {
        setQuestion(res.data);
        setTitle(res.data.title);
        setBody(res.data.body ?? "");
        setClassId(res.data.classId ?? "");
        return Promise.all([
          listClasses(res.data.courseId).then((c) => setClasses(c.data)),
          getCourse(res.data.courseId)
            .then((c) => setCourse(c.data))
            .catch(() => setCourse(null)),
        ]);
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <DetailPageSkeleton />;
  if (!question) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <div className="qa-card p-8 text-sm text-slate-500">
          <p>{error ?? "无法编辑该问题"}</p>
          <div className="mt-4">
            <Link
              href="/"
              className="inline-flex h-10 items-center rounded-xl bg-indigo-600 px-4 text-sm font-medium text-white hover:bg-indigo-700"
            >
              返回列表
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const cautious = question.answerCount > 0;
  const archived = isArchivedCourse(course);
  const len = titleLength(title);

  if (archived) {
    return (
      <div className="mx-auto w-full max-w-3xl min-w-0 px-4 py-6 sm:px-5">
        <Link
          href={`/q/${question.id}`}
          className="inline-flex h-9 items-center gap-1 rounded-lg px-2 text-xs font-medium text-slate-500 hover:bg-white hover:text-indigo-700"
        >
          <ChevronLeftIcon size={15} />
          返回问题
        </Link>
        <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900">编辑问题</h1>
        <div className="mt-4">
          <ArchivedNotice />
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl min-w-0 px-4 py-6 sm:px-5">
      <Link
        href={`/q/${question.id}`}
        className="inline-flex h-9 items-center gap-1 rounded-lg px-2 text-xs font-medium text-slate-500 hover:bg-white hover:text-indigo-700"
      >
        <ChevronLeftIcon size={15} />
        返回问题
      </Link>
      <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900">编辑问题</h1>

      {cautious && (
        <div className="mt-3 flex items-center gap-2 rounded-xl border border-amber-200/90 bg-amber-50/90 px-3.5 py-2.5 text-sm text-amber-900">
          <AlertTriangleIcon size={16} className="shrink-0 text-amber-600" />
          <span>已有回答，请谨慎修改，以免影响已有解答的上下文。</span>
        </div>
      )}

      {draft.pending && (
        <div className="mt-3">
          <DraftBanner
            draft={draft.pending}
            onRestore={() => {
              const d = draft.acceptPending();
              if (!d) return;
              if (d.title) setTitle(d.title);
              setBody(d.body ?? "");
              setClassId(d.classId ?? "");
            }}
            onDiscard={() => draft.discardPending()}
          />
        </div>
      )}

      <form
        className="qa-card mt-5 space-y-5 p-4 sm:p-6"
        onSubmit={async (e) => {
          e.preventDefault();
          setError(null);
          if (titleLength(title) < 5) {
            setError("标题至少 5 个字");
            return;
          }
          if (!body.trim() && !hasRichContent(body)) {
            setError("请填写问题正文，或添加图片、代码或公式");
            return;
          }
          const imageErr = rejectExternalImages(body);
          if (imageErr) {
            setError(imageErr);
            return;
          }
          setPending(true);
          try {
            await updateQuestion(question.id, { title, body, classId: classId || null });
            draft.clear();
            toast.success("问题修改已保存");
            router.push(`/q/${question.id}`);
          } catch (err) {
            setError(errorMessage(err));
          } finally {
            setPending(false);
          }
        }}
      >
        <label className="block text-xs font-medium text-slate-600">
          <div className="flex items-center justify-between">
            <span>标题</span>
            <span className={cn("text-[11px]", len < 5 ? "text-amber-600" : "text-slate-400")}>
              {len}/80
            </span>
          </div>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={80}
            className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
          />
        </label>

        <CourseSelector
          courses={[
            {
              id: question.courseId,
              name: question.courseName ?? "课程",
              description: null,
              term: null,
              status: "active",
              myRole: "student",
              createdAt: question.createdAt,
            },
          ]}
          classes={classes}
          courseId={question.courseId}
          classId={classId}
          onCourseChange={() => {}}
          onClassChange={setClassId}
          allowAll={false}
        />

        <div>
          <p className="mb-2 text-xs font-medium text-slate-600">正文</p>
          <MarkdownEditor value={body} onChange={setBody} height={360} />
        </div>

        {error && (
          <p className="break-words rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
            {error}
          </p>
        )}

        <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
          <Link
            href={`/q/${question.id}`}
            className="inline-flex h-11 items-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-600 hover:bg-slate-50"
          >
            取消
          </Link>
          <button
            type="submit"
            disabled={pending}
            className="inline-flex h-11 items-center rounded-xl bg-indigo-600 px-6 text-sm font-medium text-white shadow-sm shadow-indigo-600/20 hover:bg-indigo-700 disabled:opacity-50"
          >
            {pending ? "保存中…" : "保存修改"}
          </button>
        </div>
      </form>
    </div>
  );
}
