"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { Course, Tag } from "@/lib/types";
import { createQuestion, listCourses, listTags } from "@/lib/api";
import { useCourseClasses } from "@/hooks/useCourseClasses";
import { CourseSelector } from "@/components/CourseSelector";
import { DraftBanner } from "@/components/DraftBanner";
import { MarkdownEditor } from "@/components/MarkdownEditor";
import { RoleGuard } from "@/components/RoleGuard";
import { ArchivedNotice, DraftNotice } from "@/components/ArchivedNotice";
import { ChevronLeftIcon, TagIcon } from "@/components/Icons";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { useDraftAutosave } from "@/hooks/useDraftAutosave";
import {
  cn,
  COURSE_ARCHIVED_NOTICE,
  COURSE_DRAFT_NOTICE,
  errorMessage,
  hasRichContent,
  invalidStateMessage,
  isArchivedCourse,
  isDraftCourse,
  rejectExternalImages,
  titleLength,
} from "@/lib/utils";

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
  const toast = useToast();
  const [courses, setCourses] = useState<Course[]>([]);
  const [courseId, setCourseId] = useState(() => {
    if (typeof window === "undefined") return "";
    return new URLSearchParams(window.location.search).get("courseId") ?? "";
  });
  const [classId, setClassId] = useState("");
  const classes = useCourseClasses(courseId);
  const [tagsState, setTagsState] = useState<{ courseId: string; items: Tag[] }>({
    courseId: "",
    items: [],
  });
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const draft = useDraftAutosave(user?.id, "ask", {
    title,
    body,
    courseId,
    classId: classId || null,
  });

  useEffect(() => {
    void listCourses().then((res) => setCourses(res.data));
  }, []);

  useEffect(() => {
    if (!courseId) return;
    let cancelled = false;
    void listTags(courseId)
      .then((res) => {
        if (!cancelled) setTagsState({ courseId, items: res.data });
      })
      .catch(() => {
        if (!cancelled) setTagsState({ courseId, items: [] });
      });
    return () => {
      cancelled = true;
    };
  }, [courseId]);

  const tags = courseId && tagsState.courseId === courseId ? tagsState.items : [];
  const selected = courses.find((c) => c.id === courseId);
  const archived = isArchivedCourse(selected);
  const draftCourse = isDraftCourse(selected);
  const blocked = archived || draftCourse;
  const len = titleLength(title);

  const toggleTag = (id: string) => {
    setSelectedTagIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 5 ? [...prev, id] : prev,
    );
  };

  return (
    <div className="mx-auto w-full max-w-3xl min-w-0 px-4 py-6 sm:px-5">
      <Link
        href="/"
        className="inline-flex h-9 items-center gap-1 rounded-lg px-2 text-xs font-medium text-slate-500 transition-colors hover:bg-white hover:text-indigo-700"
      >
        <ChevronLeftIcon size={15} />
        返回问题列表
      </Link>

      <div className="mt-3">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">提出问题</h1>
        <p className="mt-1 text-sm text-slate-500">
          标题 5–80 字。正文支持 Markdown、LaTeX 公式与站内图片；也可只配图片、代码或公式。不允许外链图片。
        </p>
      </div>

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
        className="qa-card mt-5 space-y-5 p-4 sm:p-6"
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
              tagIds: selectedTagIds.length > 0 ? selectedTagIds : undefined,
              isAnonymous: user?.role === "student" ? isAnonymous : false,
            });
            draft.clear();
            toast.success("问题已发布");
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
            setSelectedTagIds([]);
          }}
          onClassChange={setClassId}
          allowAll={false}
          required
        />

        {archived && <ArchivedNotice />}
        {draftCourse && <DraftNotice />}

        {!blocked && (
          <>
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
                required
                placeholder="用一句话把问题说清楚（至少 5 字）"
                className="mt-1.5 h-11 w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none transition-colors focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
              />
            </label>

            {tags.length > 0 && (
              <div>
                <div className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
                  <TagIcon size={13} className="text-slate-400" />
                  <span>标签（可选，最多选 5 个）</span>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {tags.map((t) => {
                    const active = selectedTagIds.includes(t.id);
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => toggleTag(t.id)}
                        className={cn(
                          "inline-flex h-8 items-center rounded-lg px-2.5 text-xs font-medium transition-colors",
                          active
                            ? "bg-indigo-600 text-white shadow-2xs"
                            : "bg-slate-100 text-slate-600 hover:bg-indigo-50 hover:text-indigo-700",
                        )}
                      >
                        #{t.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="min-w-0">
              <p className="mb-2 text-xs font-medium text-slate-600">正文</p>
              <MarkdownEditor value={body} onChange={setBody} height={360} />
            </div>

            {user?.role === "student" && (
              <label className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5 text-sm text-slate-700 transition-colors hover:border-indigo-200">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                  checked={isAnonymous}
                  onChange={(e) => setIsAnonymous(e.target.checked)}
                />
                <span>对其他学生匿名（老师仍可看到真实作者；提交后不可取消）</span>
              </label>
            )}
          </>
        )}

        {error && (
          <p className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 break-words">
            {error}
          </p>
        )}

        {!blocked && (
          <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
            <Link
              href="/"
              className="inline-flex h-11 items-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-600 hover:bg-slate-50"
            >
              取消
            </Link>
            <button
              type="submit"
              disabled={pending}
              className="inline-flex h-11 items-center rounded-xl bg-indigo-600 px-6 text-sm font-medium text-white shadow-sm shadow-indigo-600/20 transition-colors hover:bg-indigo-700 disabled:opacity-50"
            >
              {pending ? "提交中…" : "发布问题"}
            </button>
          </div>
        )}
      </form>
    </div>
  );
}
