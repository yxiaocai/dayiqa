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
import {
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
    <div className="mx-auto w-full max-w-6xl min-w-0 px-4 py-6">
      <h1 className="text-2xl font-semibold text-slate-900">老师工作台</h1>
      <p className="mt-1 text-sm text-slate-500">处理待回答问题，管理课程、班级与成员。课程级统计不在 MVP。</p>
      <div className="mt-5 flex gap-1 overflow-x-auto rounded-lg bg-slate-100 p-1">
        {([
          { id: "queue", label: "待回答队列" },
          { id: "courses", label: "课程 / 班级" },
        ] as const).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`inline-flex h-11 shrink-0 items-center rounded-md px-3 text-sm font-medium ${tab === t.id ? "bg-white text-slate-900 shadow-sm" : "text-slate-600"}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      <p className="mt-3">
        <Link href="/teacher/moderation" className="inline-flex h-11 items-center text-sm text-indigo-600">
          内容治理（隐藏 / 软删 / 置顶）
        </Link>
      </p>
      <div className="mt-5">{tab === "queue" ? <QueuePanel /> : <CoursesPanel />}</div>
    </div>
  );
}

function QueuePanel() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [courseId, setCourseId] = useState("");
  const [classId, setClassId] = useState("");
  const classes = useCourseClasses(courseId);
  const key = `${courseId}|${classId}`;
  const [result, setResult] = useState<{ key: string; items: Question[]; error: string | null } | null>(null);
  // 结果与当前筛选不一致时视为加载中（由筛选条件推导，不在 effect 里同步 setState）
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
      />
      {isArchivedCourse(courses.find((c) => c.id === courseId)) && <ArchivedNotice />}
      {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
      {loading && <p className="text-sm text-slate-400">加载中…</p>}
      {!loading && items.length === 0 && !error && <p className="text-sm text-slate-500">当前没有待回答的问题。</p>}
      {items.map((q) => (
        <QuestionCard key={q.id} question={q} />
      ))}
    </div>
  );
}

function CoursesPanel() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [name, setName] = useState("");
  const [term, setTerm] = useState("2026-秋");
  const [description, setDescription] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});

  const reload = () => void listCourses().then((res) => setCourses(res.data));
  useEffect(() => {
    reload();
  }, []);

  return (
    <div className="grid gap-6 lg:grid-cols-5">
      <div className="space-y-3 lg:col-span-3">
        {courses.map((c) => (
          <article key={c.id} className="min-w-0 rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-semibold break-words text-slate-900">{c.name}</h3>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">{STATUS_LABEL[c.status] ?? c.status}</span>
            </div>
            <p className="mt-1 text-sm text-slate-500">{c.description}</p>
            <p className="mt-1 text-xs text-slate-500">在籍学生 {c.studentCount ?? "—"} · 成员 {c.memberCount ?? "—"}</p>
            {isArchivedCourse(c) && <div className="mt-2"><ArchivedNotice /></div>}
            <p className="mt-2 text-xs text-slate-400">创建于 {formatDateTime(c.createdAt)}</p>
            <Link href={`/teacher/courses/${c.id}`} className="mt-2 inline-flex h-11 items-center text-sm text-indigo-600">
              {isArchivedCourse(c) ? "查看课程与成员" : "管理课程与成员"}
            </Link>
          </article>
        ))}
      </div>
      <form
        className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 lg:col-span-2"
        onSubmit={async (e) => {
          e.preventDefault();
          setError(null);
          const client = courseFieldClientErrors({ name, description, term });
          setFields(client);
          if (Object.keys(client).length) {
            setError(Object.values(client)[0]);
            return;
          }
          try {
            await createCourse({ name, term, description });
            setName("");
            setDescription("");
            setFields({});
            reload();
          } catch (err) {
            setFields(fieldErrors(err));
            setError(firstFieldError(err, "name", "description", "term") || errorMessage(err));
          }
        }}
      >
        <h3 className="font-semibold text-slate-900">新建课程</h3>
        <input required placeholder="名称" value={name} onChange={(e) => setName(e.target.value)} className="h-11 w-full rounded-lg border border-slate-300 px-3 text-sm" />
        {fields.name && <p className="text-xs text-rose-600">{fields.name}</p>}
        <label className="block text-xs text-slate-600">
          <span className="flex items-center justify-between">学期 <CharCounter value={term} max={COURSE_TERM_MAX} /></span>
          <input placeholder="学期" value={term} onChange={(e) => setTerm(e.target.value)} className="mt-1 h-11 w-full rounded-lg border border-slate-300 px-3 text-sm" />
        </label>
        {fields.term && <p className="text-xs text-rose-600">{fields.term}</p>}
        <label className="block text-xs text-slate-600">
          <span className="flex items-center justify-between">简介 <CharCounter value={description} max={COURSE_DESCRIPTION_MAX} /></span>
          <textarea placeholder="简介" value={description} onChange={(e) => setDescription(e.target.value)} rows={3} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
        </label>
        {fields.description && <p className="text-xs text-rose-600">{fields.description}</p>}
        {error && <p className="text-sm text-rose-600">{error}</p>}
        <button type="submit" className="h-11 w-full rounded-lg bg-indigo-600 text-sm font-medium text-white">
          创建（默认为草稿）
        </button>
      </form>
    </div>
  );
}
