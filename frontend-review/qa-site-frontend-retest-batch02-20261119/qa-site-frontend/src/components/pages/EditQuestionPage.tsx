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
import { useAuth } from "@/context/AuthContext";
import { useDraftAutosave } from "@/hooks/useDraftAutosave";
import { errorMessage, hasRichContent, isArchivedCourse, rejectExternalImages, titleLength } from "@/lib/utils";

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
  const [question, setQuestion] = useState<Question | null>(null);
  const [course, setCourse] = useState<Course | null>(null);
  const [classes, setClasses] = useState<ClassGroup[]>([]);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [classId, setClassId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [loading, setLoading] = useState(true);

  const draft = useDraftAutosave(user?.id, `edit:${id}`, { title, body, classId: classId || null });

  useEffect(() => {
    void getQuestion(id)
      .then((res) => {
        setQuestion(res.data);
        setTitle(res.data.title);
        setBody(res.data.body ?? "");
        setClassId(res.data.classId ?? "");
        return Promise.all([
          listClasses(res.data.courseId).then((c) => setClasses(c.data)),
          getCourse(res.data.courseId).then((c) => setCourse(c.data)).catch(() => setCourse(null)),
        ]);
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <p className="px-4 py-16 text-sm text-slate-400">加载中…</p>;
  if (!question) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center text-sm text-slate-500">
        {error ?? "无法编辑该问题"}
        <div className="mt-4">
          <Link href="/" className="text-indigo-600">返回</Link>
        </div>
      </div>
    );
  }

  const cautious = question.answerCount > 0;
  const archived = isArchivedCourse(course);

  if (archived) {
    return (
      <div className="mx-auto w-full max-w-3xl min-w-0 px-4 py-6">
        <Link href={`/q/${question.id}`} className="inline-flex h-11 items-center text-xs text-slate-500">
          ← 返回问题
        </Link>
        <h1 className="mt-3 text-2xl font-semibold text-slate-900">编辑问题</h1>
        <div className="mt-4"><ArchivedNotice /></div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl min-w-0 px-4 py-6">
      <Link href={`/q/${question.id}`} className="inline-flex h-11 items-center text-xs text-slate-500">
        ← 返回问题
      </Link>
      <h1 className="mt-3 text-2xl font-semibold text-slate-900">编辑问题</h1>
      {cautious && (
        <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          已有回答，请谨慎修改
        </p>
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
        className="mt-6 space-y-5"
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
            router.push(`/q/${question.id}`);
          } catch (err) {
            setError(errorMessage(err));
          } finally {
            setPending(false);
          }
        }}
      >
        <label className="block text-xs font-medium text-slate-600">
          标题
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={80}
            className="mt-1 h-11 w-full rounded-lg border border-slate-300 px-3 text-sm"
          />
        </label>
        <CourseSelector
          courses={[{ id: question.courseId, name: question.courseName ?? "课程", description: null, term: null, status: "active", myRole: "student", createdAt: question.createdAt }]}
          classes={classes}
          courseId={question.courseId}
          classId={classId}
          onCourseChange={() => {}}
          onClassChange={setClassId}
          allowAll={false}
        />
        <MarkdownEditor value={body} onChange={setBody} height={380} />
        {error && <p className="break-words rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
        <button type="submit" disabled={pending} className="h-11 rounded-lg bg-indigo-600 px-5 text-sm font-medium text-white disabled:opacity-50">
          {pending ? "保存中…" : "保存修改"}
        </button>
      </form>
    </div>
  );
}
