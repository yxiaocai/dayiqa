"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { Course, Question, QuestionSort, Tag } from "@/lib/types";
import { listCourses, listQuestions, listTags } from "@/lib/api";
import { useCourseClasses } from "@/hooks/useCourseClasses";
import { CourseSelector } from "@/components/CourseSelector";
import { QuestionCard } from "@/components/QuestionCard";
import { QuestionCardSkeleton } from "@/components/Skeleton";
import {
  BookOpenIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  PlusIcon,
  SearchIcon,
  TagIcon,
  XIcon,
} from "@/components/Icons";
import { useAuth } from "@/context/AuthContext";
import { ArchivedNotice, DraftNotice } from "@/components/ArchivedNotice";
import {
  cn,
  COURSE_DRAFT_NOTICE,
  errorMessage,
  isArchivedCourse,
  isDraftCourse,
  STATUS_LABEL,
} from "@/lib/utils";

const SORTS: { id: QuestionSort; label: string }[] = [
  { id: "latest", label: "最新" },
  { id: "hot", label: "热门" },
  { id: "unsolved", label: "未解决" },
];

export function HomePage() {
  const { user, ready } = useAuth();
  const [courseId, setCourseId] = useState(() => {
    if (typeof window === "undefined") return "";
    return new URLSearchParams(window.location.search).get("courseId") ?? "";
  });
  const [classId, setClassId] = useState("");
  const [tagId, setTagId] = useState("");
  const classes = useCourseClasses(courseId);
  const [tagsState, setTagsState] = useState<{ courseId: string; items: Tag[] }>({
    courseId: "",
    items: [],
  });
  const [sort, setSort] = useState<QuestionSort>("latest");
  const [keyword, setKeyword] = useState("");
  const [appliedQ, setAppliedQ] = useState("");
  const [page, setPage] = useState(1);
  const [searchHint, setSearchHint] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<{ userId: string; list: Course[] }>({
    userId: "",
    list: [],
  });

  useEffect(() => {
    if (!ready || !user) return;
    let cancelled = false;
    void listCourses()
      .then((res) => {
        if (!cancelled) setLoaded({ userId: user.id, list: res.data });
      })
      .catch((e: Error) => {
        if (!cancelled) setError(e.message);
      });
    return () => {
      cancelled = true;
    };
  }, [ready, user]);

  useEffect(() => {
    if (!courseId || !user) return;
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
  }, [courseId, user]);

  const courses = user && loaded.userId === user.id ? loaded.list : [];
  const tags = courseId && tagsState.courseId === courseId ? tagsState.items : [];

  const queryKey = JSON.stringify([
    user?.id ?? null,
    courseId,
    classId,
    tagId,
    appliedQ ? "search" : sort,
    appliedQ,
    page,
  ]);
  const [result, setResult] = useState<{ key: string; questions: Question[]; total: number } | null>(
    null,
  );
  useEffect(() => {
    if (!ready || !user) return;
    let cancelled = false;
    void listQuestions({
      courseId: courseId || undefined,
      classId: classId || undefined,
      tag: tagId || undefined,
      sort: appliedQ ? undefined : sort,
      q: appliedQ || undefined,
      page,
      pageSize: 20,
    })
      .then((res) => {
        if (cancelled) return;
        setError(null);
        setResult({
          key: queryKey,
          questions: res.data,
          total: res.meta?.total ?? res.data.length,
        });
      })
      .catch((e: Error) => {
        if (cancelled) return;
        setError(errorMessage(e, appliedQ ? "请输入关键词" : "操作失败"));
        setResult({ key: queryKey, questions: [], total: 0 });
      });
    return () => {
      cancelled = true;
    };
  }, [ready, courseId, classId, tagId, sort, appliedQ, page, user, queryKey]);

  const current = user && result?.key === queryKey ? result : null;
  const questions = current?.questions ?? [];
  const total = current?.total ?? 0;
  const loading = !ready || (!!user && !current);

  const selected = courses.find((c) => c.id === courseId);
  const archived = isArchivedCourse(selected);
  const draftCourse = isDraftCourse(selected);

  const emptyHint = useMemo(() => {
    if (!user) return "登录后即可按课程浏览与搜索问题。";
    if (appliedQ) return `没有找到与「${appliedQ}」匹配的问题，试试更换关键词。`;
    if (tagId) return "该标签下暂无问题，可清除标签筛选查看更多。";
    if (sort === "unsolved") return "当前筛选下没有未解决问题，大家都很棒！";
    if (archived) return "该课程已归档，当前只读。";
    if (draftCourse) return COURSE_DRAFT_NOTICE;
    return "还没有问题，来提出第一个问题吧。";
  }, [user, appliedQ, tagId, sort, archived, draftCourse]);

  const clearSearch = () => {
    setKeyword("");
    setAppliedQ("");
    setSearchHint(false);
    setPage(1);
  };

  const askHref = courseId && !archived && !draftCourse ? `/ask?courseId=${encodeURIComponent(courseId)}` : "/ask";

  return (
    <div className="mx-auto w-full max-w-6xl min-w-0 px-4 py-6 sm:px-5">
      {/* 顶部标题区 */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">课程问答广场</h1>
            {selected && (
              <span
                className={cn(
                  "rounded-full px-2.5 py-0.5 text-xs font-medium",
                  selected.status === "active"
                    ? "bg-emerald-50 text-emerald-700"
                    : selected.status === "archived"
                      ? "bg-slate-200 text-slate-700"
                      : "bg-amber-50 text-amber-700",
                )}
              >
                {STATUS_LABEL[selected.status]}
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-slate-500">
            按课程、班级与标签快速定位，支持 Markdown 代码与 LaTeX 公式检索。
          </p>
        </div>

        {user && user.role !== "admin" && !archived && !draftCourse && (
          <Link
            href={askHref}
            className="inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-4 text-sm font-medium text-white shadow-sm shadow-indigo-600/20 transition-all hover:bg-indigo-700"
          >
            <PlusIcon size={17} />
            我要提问
          </Link>
        )}
      </div>

      {/* 课程概览条（选中课程且有简介时） */}
      {selected && (selected.description || selected.term) && (
        <div className="mt-4 flex flex-col gap-1.5 rounded-2xl border border-indigo-100/90 bg-gradient-to-r from-indigo-50/75 via-white to-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-900">
              <BookOpenIcon size={15} className="shrink-0 text-indigo-600" />
              <span className="truncate">{selected.name}</span>
              {selected.term && (
                <span className="rounded-md bg-white px-2 py-0.5 text-xs font-normal text-slate-500 ring-1 ring-slate-200/80">
                  {selected.term}
                </span>
              )}
            </div>
            {selected.description && (
              <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-600">
                {selected.description}
              </p>
            )}
          </div>
          {typeof selected.questionCount === "number" && (
            <div className="shrink-0 text-xs text-slate-500">
              共 <span className="font-semibold text-slate-800">{selected.questionCount}</span> 个问题
            </div>
          )}
        </div>
      )}

      {archived && (
        <div className="mt-4">
          <ArchivedNotice />
        </div>
      )}
      {draftCourse && (
        <div className="mt-4">
          <DraftNotice />
        </div>
      )}

      {/* 筛选与搜索面板 */}
      <div className="qa-card mt-5 space-y-3.5 p-4 sm:p-5">
        <CourseSelector
          courses={courses}
          classes={classes}
          courseId={courseId}
          classId={classId}
          onCourseChange={(id) => {
            setCourseId(id);
            setClassId("");
            setTagId("");
            setPage(1);
          }}
          onClassChange={(id) => {
            setClassId(id);
            setPage(1);
          }}
        />

        <form
          className="flex flex-col gap-2 sm:flex-row"
          onSubmit={(e) => {
            e.preventDefault();
            if (!keyword.trim()) {
              setSearchHint(true);
              setAppliedQ("");
              setPage(1);
              return;
            }
            setSearchHint(false);
            setPage(1);
            setAppliedQ(keyword.trim());
          }}
        >
          <div className="relative min-w-0 flex-1">
            <SearchIcon
              size={16}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              value={keyword}
              onChange={(e) => {
                setKeyword(e.target.value);
                if (searchHint && e.target.value.trim()) setSearchHint(false);
              }}
              placeholder="搜索问题标题或正文关键词…"
              className="h-11 w-full min-w-0 rounded-xl border border-slate-200 bg-slate-50/50 pl-10 pr-10 text-sm text-slate-900 transition-colors focus:border-indigo-400 focus:bg-white focus:ring-2 focus:ring-indigo-100"
            />
            {(keyword || appliedQ) && (
              <button
                type="button"
                aria-label="清除搜索"
                onClick={clearSearch}
                className="absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <XIcon size={15} />
              </button>
            )}
          </div>
          <button
            type="submit"
            className="inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-5 text-sm font-medium text-slate-700 shadow-2xs transition-colors hover:border-indigo-200 hover:bg-indigo-50/40 hover:text-indigo-700"
          >
            <SearchIcon size={15} />
            搜索
          </button>
        </form>

        {searchHint && (
          <p className="text-xs font-medium text-amber-700">请输入关键词后再搜索</p>
        )}

        {/* 标签筛选（选中课程且该课程有标签时） */}
        {tags.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            <span className="inline-flex items-center gap-1 text-xs text-slate-400">
              <TagIcon size={12} />
              标签：
            </span>
            <button
              type="button"
              onClick={() => {
                setTagId("");
                setPage(1);
              }}
              className={cn(
                "inline-flex h-8 items-center rounded-lg px-2.5 text-xs font-medium transition-colors",
                !tagId
                  ? "bg-indigo-600 text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200/70",
              )}
            >
              全部
            </button>
            {tags.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTagId((prev) => (prev === t.id ? "" : t.id));
                  setPage(1);
                }}
                className={cn(
                  "inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-xs font-medium transition-colors",
                  tagId === t.id
                    ? "bg-indigo-600 text-white"
                    : "bg-indigo-50/70 text-indigo-700 hover:bg-indigo-100/80",
                )}
              >
                <span>#{t.name}</span>
                {typeof t.questionCount === "number" && (
                  <span className={tagId === t.id ? "text-indigo-200" : "text-indigo-400"}>
                    {t.questionCount}
                  </span>
                )}
              </button>
            ))}
          </div>
        )}

        {/* 排序切换 & 统计栏 */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
          {!appliedQ ? (
            <div className="inline-flex rounded-xl bg-slate-100/90 p-1">
              {SORTS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setSort(s.id);
                    setPage(1);
                  }}
                  className={cn(
                    "inline-flex h-9 min-w-[4.25rem] items-center justify-center rounded-lg px-3 text-sm font-medium transition-all",
                    sort === s.id
                      ? "bg-white text-indigo-700 shadow-xs"
                      : "text-slate-600 hover:text-slate-900",
                  )}
                >
                  {s.label}
                </button>
              ))}
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
              <span>
                搜索「<strong className="font-semibold text-slate-900">{appliedQ}</strong>」
              </span>
              <button
                type="button"
                onClick={clearSearch}
                className="inline-flex h-8 items-center rounded-lg bg-slate-100 px-2.5 text-xs font-medium text-slate-600 hover:bg-slate-200/80"
              >
                退出搜索
              </button>
            </div>
          )}
          <span className="text-xs font-medium text-slate-400">共 {total} 条</span>
        </div>
      </div>

      {/* 问题列表 */}
      <div className="mt-4 space-y-3">
        {error && (
          <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </p>
        )}

        {loading && (
          <div className="space-y-3">
            <QuestionCardSkeleton />
            <QuestionCardSkeleton />
            <QuestionCardSkeleton />
          </div>
        )}

        {!loading && questions.length === 0 && (
          <div className="qa-card flex flex-col items-center justify-center border-dashed px-6 py-16 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
              <BookOpenIcon size={24} />
            </span>
            <p className="mt-3 text-sm font-medium text-slate-700">{emptyHint}</p>
            <div className="mt-4 flex flex-wrap justify-center gap-2.5">
              {!user ? (
                <Link
                  href="/login"
                  className="inline-flex h-11 items-center rounded-xl bg-indigo-600 px-5 text-sm font-medium text-white shadow-xs hover:bg-indigo-700"
                >
                  去登录
                </Link>
              ) : (
                <>
                  {(appliedQ || tagId || classId) && (
                    <button
                      type="button"
                      onClick={() => {
                        clearSearch();
                        setTagId("");
                        setClassId("");
                      }}
                      className="inline-flex h-11 items-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
                    >
                      重置筛选
                    </button>
                  )}
                  {user.role !== "admin" && !archived && !draftCourse && courses.length > 0 && (
                    <Link
                      href={askHref}
                      className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-indigo-600 px-4 text-sm font-medium text-white hover:bg-indigo-700"
                    >
                      <PlusIcon size={16} />
                      提一个问题
                    </Link>
                  )}
                  {user.role === "student" && courses.length === 0 && (
                    <Link
                      href="/join"
                      className="inline-flex h-11 items-center rounded-xl bg-indigo-600 px-4 text-sm font-medium text-white hover:bg-indigo-700"
                    >
                      用邀请码加入课程
                    </Link>
                  )}
                </>
              )}
            </div>
          </div>
        )}

        {!loading && questions.map((q) => <QuestionCard key={q.id} question={q} />)}

        {total > 20 && (
          <div className="flex items-center justify-center gap-2 pt-3 text-sm">
            <button
              type="button"
              className="inline-flex h-10 items-center gap-1 rounded-xl border border-slate-200 bg-white px-3.5 font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeftIcon size={15} />
              上一页
            </button>
            <span className="px-2 text-xs font-medium text-slate-500">
              第 {page} / {Math.max(1, Math.ceil(total / 20))} 页
            </span>
            <button
              type="button"
              className="inline-flex h-10 items-center gap-1 rounded-xl border border-slate-200 bg-white px-3.5 font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45"
              disabled={page >= Math.ceil(total / 20)}
              onClick={() => setPage((p) => p + 1)}
            >
              下一页
              <ChevronRightIcon size={15} />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
