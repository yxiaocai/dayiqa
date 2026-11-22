"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { Course } from "@/lib/types";
import { createQuestion, listCourses } from "@/lib/api";
import { useCourseClasses } from "@/hooks/useCourseClasses";
import { CourseSelector } from "@/components/CourseSelector";
import { DraftBanner } from "@/components/DraftBanner";
import { MarkdownEditor } from "@/components/MarkdownEditor";
import { RoleGuard } from "@/components/RoleGuard";
import { useAuth } from "@/context/AuthContext";
import { useDraftAutosave } from "@/hooks/useDraftAutosave";
import { ArchivedNotice, DraftNotice } from "@/components/ArchivedNotice";
import { COURSE_ARCHIVED_NOTICE, COURSE_DRAFT_NOTICE, errorMessage, hasRichContent, invalidStateMessage, isArchivedCourse, isDraftCourse, rejectExternalImages, titleLength } from "@/lib/utils";

export function AskPage() {
  return (
    <RoleGuard roles={["student", "teacher"]} hint="登录后才能提问。管理员请使用管理后台。">
      <AskForm />
    </RoleGuard>
  );
}

function AskForm() {
  const router = useRouter();
  const { user } = useAuth();
  const [courses, setCourses] = useState<Course[]>([]);
  const [courseId, setCourseId] = useState("");
  const [classId, setClassId] = useState("");
  const classes = useCourseClasses(courseId);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const draft = useDraftAutosave(user?.id, "ask", { title, body, courseId, classId: classId || null });

  useEffect(() => {
    void listCourses().then((res) => setCourses(res.data));
  }, []);


  const selected = courses.find((c) => c.id === courseId);
  const archived = isArchivedCourse(selected);
  const draftCourse = isDraftCourse(selected);
  const blocked = archived || draftCourse;

  return (
    <div className="mx-auto w-full max-w-3xl min-w-0 px-4 py-6">
      <h1 className="text-2xl font-semibold text-slate-900">提出问题</h1>
      <p className="mt-1 text-sm text-slate-500">
        标题 5–80 字。正文支持 Markdown、公式与站内图片；也可只配图片、代码或公式。不允许外链图片。
      </p>
      {draft.pending && (
        <div className="mt-4">
          <DraftBanner
            draft={draft.pending}
            onRestore={() => {
              const d = draft.acceptPending();
              if (!d) return;
              setTitle(d.title ?? "");
              setBody(d.body ?? "");
              if (d.courseId) setCourseId(d.courseId);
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
          if (!courseId) {
            setError("请选择课程");
            return;
          }
          if (courses.find((c) => c.id === courseId)?.status === "archived") {
            setError(COURSE_ARCHIVED_NOTICE);
            return;
          }
          if (courses.find((c) => c.id === courseId)?.status === "draft") {
            setError(COURSE_DRAFT_NOTICE);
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
            const res = await createQuestion({
              title,
              body,
              courseId,
              classId: classId || null,
              isAnonymous: user?.role === "student" ? isAnonymous : false,
            });
            draft.clear();
            router.push(`/q/${res.data.id}`);
          } catch (err) {
            setError(errorMessage(err, invalidStateMessage({ course: selected })));
          } finally {
            setPending(false);
          }
        }}
      >
        <CourseSelector
          courses={courses}
          classes={classes}
          courseId={courseId}
          classId={classId}
          onCourseChange={(id) => {
            setCourseId(id);
            setClassId("");
          }}
          onClassChange={setClassId}
          allowAll={false}
          required
        />
        {archived && <ArchivedNotice />}
        {draftCourse && <DraftNotice />}
        {!blocked && <label className="block text-xs font-medium text-slate-600">
          标题
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={80}
            required
            placeholder="用一句话把问题说清楚"
            className="mt-1 h-11 w-full min-w-0 rounded-lg border border-slate-300 px-3 text-sm outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
          />
          <span className="mt-1 block text-right text-[11px] text-slate-400">{titleLength(title)}/80</span>
        </label>}
        {!blocked && <div className="min-w-0">
          <p className="mb-2 text-xs font-medium text-slate-600">正文</p>
          <MarkdownEditor value={body} onChange={setBody} height={380} />
        </div>}
        {!blocked && user?.role === "student" && (
          <label className="flex min-h-11 items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              className="h-4 w-4"
              checked={isAnonymous}
              onChange={(e) => setIsAnonymous(e.target.checked)}
            />
            对其他学生匿名（老师仍可看到真实作者；提交后不可取消）
          </label>
        )}
        {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700 break-words">{error}</p>}
        {!blocked && (
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={pending}
            className="h-11 rounded-lg bg-indigo-600 px-5 text-sm font-medium text-white disabled:opacity-50"
          >
            {pending ? "提交中…" : "发布问题"}
          </button>
        </div>
        )}
      </form>
    </div>
  );
}
