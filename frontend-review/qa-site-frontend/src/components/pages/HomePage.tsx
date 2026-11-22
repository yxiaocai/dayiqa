"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { ClassGroup, Course, Question, QuestionSort } from "@/lib/types";
import { listClasses, listCourses, listQuestions } from "@/lib/api";
import { CourseSelector } from "@/components/CourseSelector";
import { QuestionCard } from "@/components/QuestionCard";
import { useAuth } from "@/context/AuthContext";
import { ArchivedNotice } from "@/components/ArchivedNotice";
import { cn, isArchivedCourse } from "@/lib/utils";

const SORTS: { id: QuestionSort; label: string }[] = [
  { id: "latest", label: "最新" },
  { id: "hot", label: "热门" },
  { id: "unsolved", label: "未解决" },
];

export function HomePage() {
  const { user, ready } = useAuth();
  const [courses, setCourses] = useState<Course[]>([]);
  const [classes, setClasses] = useState<ClassGroup[]>([]);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [total, setTotal] = useState(0);
  const [courseId, setCourseId] = useState("");
  const [classId, setClassId] = useState("");
  const [sort, setSort] = useState<QuestionSort>("latest");
  const [keyword, setKeyword] = useState("");
  const [appliedQ, setAppliedQ] = useState("");
  const [searchHint, setSearchHint] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!ready || !user) {
      setCourses([]);
      return;
    }
    void listCourses()
      .then((res) => setCourses(res.data))
      .catch((e: Error) => setError(e.message));
  }, [ready, user]);

  useEffect(() => {
    if (!courseId) {
      setClasses([]);
      setClassId("");
      return;
    }
    void listClasses(courseId).then((res) => setClasses(res.data));
  }, [courseId]);

  useEffect(() => {
    if (!ready) return;
    if (!user) {
      setQuestions([]);
      setTotal(0);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    void listQuestions({
      courseId: courseId || undefined,
      classId: classId || undefined,
      sort,
      q: appliedQ || undefined,
      pageSize: 20,
    })
      .then((res) => {
        if (cancelled) return;
        setQuestions(res.data);
        setTotal(res.meta?.total ?? res.data.length);
      })
      .catch((e: Error) => {
        if (!cancelled) setError(e.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [ready, courseId, classId, sort, appliedQ, user]);

  const selected = courses.find((c) => c.id === courseId);
  const archived = isArchivedCourse(selected);

  const emptyHint = useMemo(() => {
    if (!user) return "登录后即可按课程浏览与搜索问题。";
    if (appliedQ) return "没有匹配的问题，试试其他关键词。";
    if (sort === "unsolved") return "当前筛选下没有未解决问题。";
    if (archived) return "该课程已归档，当前只读。";
    return "还没有问题，来提第一个吧。";
  }, [user, appliedQ, sort, archived]);

  return (
    <div className="mx-auto w-full max-w-6xl min-w-0 px-4 py-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold text-slate-900">问题列表</h1>
          <p className="mt-1 text-sm text-slate-500">按课程、班级筛选，或搜索标题与正文。</p>
        </div>
        {user && user.role !== "admin" && !archived && (
          <Link
            href="/ask"
            className="inline-flex h-11 items-center justify-center rounded-lg bg-indigo-600 px-4 text-sm font-medium text-white"
          >
            我要提问
          </Link>
        )}
      </div>
      {archived && <div className="mt-4"><ArchivedNotice /></div>}

      <div className="mt-5 space-y-3 rounded-xl border border-slate-200 bg-white p-3 sm:p-4">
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
        <form
          className="flex flex-col gap-2 sm:flex-row"
          onSubmit={(e) => {
            e.preventDefault();
            if (!keyword.trim()) {
              setSearchHint(true);
              setAppliedQ("");
              return;
            }
            setSearchHint(false);
            setAppliedQ(keyword.trim());
          }}
        >
          <input
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="搜索问题标题或正文"
            className="h-11 min-w-0 flex-1 rounded-lg border border-slate-300 px-3 text-sm outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
          />
          <button type="submit" className="h-11 rounded-lg border border-slate-300 px-4 text-sm font-medium text-slate-700">
            搜索
          </button>
        </form>
        {searchHint && <p className="text-sm text-amber-700">请输入关键词后再搜索</p>}
        <div className="flex flex-wrap gap-1">
          {SORTS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSort(s.id)}
              className={cn(
                "inline-flex h-11 items-center rounded-full px-3 text-sm",
                sort === s.id ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-600",
              )}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      <p className="mt-4 text-xs text-slate-400">共 {total} 条</p>
      <div className="mt-3 space-y-3">
        {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
        {loading && <p className="py-8 text-center text-sm text-slate-400">加载中…</p>}
        {!loading && questions.length === 0 && (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white py-16 text-center text-sm text-slate-500">
            {emptyHint}
            {!user && (
              <div className="mt-3">
                <Link href="/login" className="inline-flex h-11 items-center text-indigo-600">
                  去登录
                </Link>
              </div>
            )}
          </div>
        )}
        {questions.map((q) => (
          <QuestionCard key={q.id} question={q} />
        ))}
      </div>
    </div>
  );
}
