"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { Course, Question } from "@/lib/types";
import { createCourse, getTeacherQueue, listCourses } from "@/lib/api";
import { useCourseClasses } from "@/hooks/useCourseClasses";
import { RoleGuard } from "@/components/RoleGuard";
import { CourseSelector } from "@/components/CourseSelector";
import { QuestionCard } from "@/components/QuestionCard";
import { ArchivedNotice } from "@/components/ArchivedNotice";
import { CharCounter } from "@/components/CharCounter";
import { QuestionCardSkeleton } from "@/components/Skeleton";
import {
  BookOpenIcon,
  MessageSquareIcon,
  PlusIcon,
  ShieldIcon,
  UsersIcon,
} from "@/components/Icons";
import { useToast } from "@/context/ToastContext";
import {
  cn,
  COURSE_DESCRIPTION_MAX,
  COURSE_TERM_MAX,
  STATUS_LABEL,
  courseFieldClientErrors,
  errorMessage,
  fieldErrors,
  firstFieldError,
  formatDateTime,
  isArchivedCourse,
} from "@/lib/utils";

export function TeacherPage() {
  return (
    <RoleGuard roles={["teacher"]} hint="老师工作台仅对任课教师开放。管理员请使用管理后台。">
      <TeacherDashboard />
    </RoleGuard>
  );
}

function TeacherDashboard() {
  const [tab, setTab] = useState<"queue" | "courses">("queue");
  return (
    <div className="ui-container">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="ui-page-title">老师工作台</h1>
          <p className="mt-1 text-[13px] text-slate-500">待回答问题与课程管理</p>
        </div>
        <Link href="/teacher/moderation" className="ui-btn ui-btn-secondary" title="隐藏 / 软删 / 置顶">
          <ShieldIcon size={15} />
          内容治理
        </Link>
      </div>

      <div className="ui-tabs mt-5" role="tablist" aria-label="工作台视图">
        {(
          [
            { id: "queue", label: "待回答队列", icon: <MessageSquareIcon size={15} /> },
            { id: "courses", label: "课程与班级", icon: <BookOpenIcon size={15} /> },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className="ui-tab"
          >
            {t.icon}
            {t.label}
          </button>
        ))}
      </div>

      <div className="mt-4">{tab === "queue" ? <QueuePanel /> : <CoursesPanel />}</div>
    </div>
  );
}

function QueuePanel() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [courseId, setCourseId] = useState("");
  const [classId, setClassId] = useState("");
  const classes = useCourseClasses(courseId);
  const key = `${courseId}|${classId}`;
  const [result, setResult] = useState<{ key: string; items: Question[]; error: string | null } | null>(
    null,
  );
  const current = result?.key === key ? result : null;
  const loading = !current;
  const items = current?.items ?? [];
  const error = current?.error ?? null;

  useEffect(() => {
    void listCourses().then((res) => setCourses(res.data));
  }, []);
  useEffect(() => {
    let cancelled = false;
    void getTeacherQueue({ courseId: courseId || undefined, classId: classId || undefined })
      .then((res) => {
        if (!cancelled) setResult({ key, items: res.data, error: null });
      })
      .catch((e: Error) => {
        if (!cancelled) setResult({ key, items: [], error: errorMessage(e) });
      });
    return () => {
      cancelled = true;
    };
  }, [courseId, classId, key]);

  return (
    <div className="space-y-3">
      <div className="lg:max-w-[26rem]">
        <CourseSelector
          compact
          courses={courses}
          classes={classes}
          courseId={courseId}
          classId={classId}
          onCourseChange={(id) => {
            setCourseId(id);
            setClassId("");
          }}
          onClassChange={setClassId}
        />
      </div>

      {isArchivedCourse(courses.find((c) => c.id === courseId)) && <ArchivedNotice />}
      {error && (
        <p role="alert" className="ui-notice ui-notice-danger">
          {error}
        </p>
      )}
      {loading && (
        <div className="qa-list" aria-busy="true">
          <QuestionCardSkeleton />
          <QuestionCardSkeleton />
        </div>
      )}
      {!loading && items.length === 0 && !error && (
        <div className="qa-card px-6 py-14 text-center text-sm text-slate-500">
          当前筛选下没有待回答的问题。
        </div>
      )}
      {!loading && items.length > 0 && (
        <div className="qa-list">
          {items.map((q) => (
            <QuestionCard key={q.id} question={q} />
          ))}
        </div>
      )}
    </div>
  );
}

function CoursesPanel() {
  const toast = useToast();
  const [courses, setCourses] = useState<Course[]>([]);
  const [name, setName] = useState("");
  const [term, setTerm] = useState("2026-秋");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);

  const reload = () => void listCourses().then((res) => setCourses(res.data));
  useEffect(() => {
    reload();
  }, []);

  return (
    <div className="grid gap-6 lg:grid-cols-5">
      <div className="space-y-3 lg:col-span-3">
        {courses.length === 0 && (
          <div className="qa-card border-dashed px-6 py-14 text-center text-sm text-slate-500">
            还没有课程，在右侧创建你的第一门课程吧。
          </div>
        )}
        {courses.map((c) => (
          <article key={c.id} className="qa-card qa-card-hover min-w-0 p-5">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-semibold break-words text-slate-900">{c.name}</h3>
              <span
                className={cn(
                  "rounded-full px-2.5 py-0.5 text-xs font-medium",
                  c.status === "active"
                    ? "bg-emerald-50 text-emerald-700"
                    : c.status === "archived"
                      ? "bg-slate-200 text-slate-700"
                      : "bg-amber-50 text-amber-700",
                )}
              >
                {STATUS_LABEL[c.status] ?? c.status}
              </span>
              {c.term && (
                <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs text-slate-500">
                  {c.term}
                </span>
              )}
            </div>
            {c.description && (
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{c.description}</p>
            )}
            <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1">
                <UsersIcon size={13} className="text-slate-400" />
                在籍学生 {c.studentCount ?? "—"} · 成员 {c.memberCount ?? "—"}
              </span>
              <span className="text-slate-400">· 创建于 {formatDateTime(c.createdAt)}</span>
            </div>
            {isArchivedCourse(c) && (
              <div className="mt-3">
                <ArchivedNotice />
              </div>
            )}
            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
              <Link
                href={`/teacher/courses/${c.id}`}
                className="inline-flex h-9 items-center rounded-xl bg-indigo-600 px-3.5 text-xs font-medium text-white transition-colors hover:bg-indigo-700"
              >
                {isArchivedCourse(c) ? "查看课程与成员" : "管理课程与成员"}
              </Link>
              <Link
                href={`/?courseId=${encodeURIComponent(c.id)}`}
                className="inline-flex h-9 items-center rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                浏览问答
              </Link>
            </div>
          </article>
        ))}
      </div>

      <form
        className="qa-card h-fit space-y-4 p-5 lg:col-span-2"
        onSubmit={async (e) => {
          e.preventDefault();
          setError(null);
          const client = courseFieldClientErrors({ name, description, term });
          setFields(client);
          if (Object.keys(client).length) {
            setError(Object.values(client)[0]);
            return;
          }
          setPending(true);
          try {
            await createCourse({ name, term, description });
            setName("");
            setDescription("");
            setFields({});
            reload();
            toast.success("已创建草稿课程");
          } catch (err) {
            setFields(fieldErrors(err));
            setError(firstFieldError(err, "name", "description", "term") || errorMessage(err));
          } finally {
            setPending(false);
          }
        }}
      >
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
            <PlusIcon size={16} />
          </span>
          <h3 className="font-semibold text-slate-900">新建课程</h3>
        </div>
        <label className="block text-xs font-medium text-slate-600">
          课程名称
          <input
            required
            placeholder="例如：数据结构 2026 秋"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="ui-input mt-1.5"
          />
          {fields.name && <p className="mt-1 text-xs text-rose-600">{fields.name}</p>}
        </label>
        <label className="block text-xs font-medium text-slate-600">
          <span className="flex items-center justify-between">
            学期 <CharCounter value={term} max={COURSE_TERM_MAX} />
          </span>
          <input
            placeholder="例如：2026-秋"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            className="ui-input mt-1.5"
          />
          {fields.term && <p className="mt-1 text-xs text-rose-600">{fields.term}</p>}
        </label>
        <label className="block text-xs font-medium text-slate-600">
          <span className="flex items-center justify-between">
            课程简介 <CharCounter value={description} max={COURSE_DESCRIPTION_MAX} />
          </span>
          <textarea
            placeholder="答疑规范、考核说明或参考资料…"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={3}
            className="ui-input mt-1.5 h-auto py-2 leading-relaxed"
          />
          {fields.description && <p className="mt-1 text-xs text-rose-600">{fields.description}</p>}
        </label>
        {error && (
          <p className="ui-notice ui-notice-danger">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={pending}
          className="h-11 w-full rounded-xl bg-indigo-600 text-sm font-medium text-white transition-colors hover:bg-indigo-700 disabled:opacity-50"
        >
          {pending ? "创建中…" : "创建课程（默认为草稿）"}
        </button>
      </form>
    </div>
  );
}
