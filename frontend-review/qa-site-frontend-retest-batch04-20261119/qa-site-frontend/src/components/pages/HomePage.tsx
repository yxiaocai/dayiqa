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

  const resetFilters = () => {
    clearSearch();
    setTagId("");
    setClassId("");
  };

  return (
    <div className="ui-container">
      {/* 页头：只保留标题、当前课程上下文与课程内提问入口 */}
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h1 className="ui-page-title">{selected ? selected.name : "课程问答"}</h1>
          {selected ? (
            <p className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] text-slate-500">
              <span
                className={cn(
                  "font-medium",
                  selected.status === "active"
                    ? "text-emerald-700"
                    : selected.status === "archived"
                      ? "text-slate-500"
                      : "text-amber-700",
                )}
              >
                {STATUS_LABEL[selected.status]}
              </span>
              {selected.term && <span>· {selected.term}</span>}
              {typeof selected.questionCount === "number" && <span>· {selected.questionCount} 个问题</span>}
              {selected.description && (
                <span className="hidden max-w-xl truncate md:inline">· {selected.description}</span>
              )}
            </p>
          ) : (
            <p className="mt-1 text-[13px] text-slate-500">你所在课程的全部问题</p>
          )}
        </div>

        {user && user.role !== "admin" && selected && !archived && !draftCourse && (
          <Link href={askHref} className="ui-btn ui-btn-secondary">
            <PlusIcon size={15} />
            在本课程提问
          </Link>
        )}
      </div>

      {(archived || draftCourse) && (
        <div className="mt-4">{archived ? <ArchivedNotice /> : <DraftNotice />}</div>
      )}

      {/* 工具栏：搜索 + 课程 / 班级筛选 */}
      <div className="mt-5 flex flex-col gap-2 lg:flex-row lg:items-start">
        <form
          role="search"
          className="flex min-w-0 flex-1 gap-2"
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
              size={15}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
            <input
              type="search"
              value={keyword}
              aria-label="搜索问题"
              aria-describedby={searchHint ? "search-hint" : undefined}
              onChange={(e) => {
                setKeyword(e.target.value);
                if (searchHint && e.target.value.trim()) setSearchHint(false);
              }}
              placeholder="搜索问题标题或正文关键词…"
              className="ui-input pl-9 pr-9 [&::-webkit-search-cancel-button]:hidden"
            />
            {(keyword || appliedQ) && (
              <button
                type="button"
                aria-label="清除搜索"
                onClick={clearSearch}
                className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <XIcon size={14} />
              </button>
            )}
          </div>
          <button type="submit" className="ui-btn ui-btn-secondary h-10">
            搜索
          </button>
        </form>

        <CourseSelector
          compact
          className="lg:w-[26rem] lg:flex-none"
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
      </div>

      {searchHint && (
        <p id="search-hint" role="alert" className="mt-2 text-xs font-medium text-amber-700">
          请输入关键词后再搜索
        </p>
      )}

      {/* 标签：轻量文字过滤，窄屏横向滚动 */}
      {tags.length > 0 && (
        <div className="no-scrollbar -mx-4 mt-3 flex items-center gap-1 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0">
          <TagIcon size={13} className="mr-1 shrink-0 text-slate-400" />
          {[{ id: "", name: "全部", questionCount: undefined as number | undefined }, ...tags].map((t) => {
            const active = tagId === t.id;
            return (
              <button
                key={t.id || "all"}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setTagId(t.id && tagId === t.id ? "" : t.id);
                  setPage(1);
                }}
                className={cn(
                  "inline-flex h-7 shrink-0 items-center gap-1 rounded-md px-2 text-[13px] transition-colors",
                  active
                    ? "bg-slate-900 font-medium text-white"
                    : "text-slate-600 hover:bg-slate-200/60 hover:text-slate-900",
                )}
              >
                {t.id ? `#${t.name}` : t.name}
                {typeof t.questionCount === "number" && (
                  <span className={cn("tabular-nums", active ? "text-slate-300" : "text-slate-400")}>
                    {t.questionCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* 排序 / 搜索状态 与 结果数 */}
      <div className="mt-4 flex min-h-8 flex-wrap items-center justify-between gap-2">
        {!appliedQ ? (
          <div className="ui-segment" role="group" aria-label="排序">
            {SORTS.map((s) => (
              <button
                key={s.id}
                type="button"
                aria-pressed={sort === s.id}
                onClick={() => {
                  setSort(s.id);
                  setPage(1);
                }}
              >
                {s.label}
              </button>
            ))}
          </div>
        ) : (
          <div className="flex min-w-0 flex-wrap items-center gap-2 text-sm text-slate-600">
            <span className="min-w-0 truncate">
              搜索「<strong className="font-semibold text-slate-900">{appliedQ}</strong>」
            </span>
            <button type="button" onClick={clearSearch} className="ui-btn ui-btn-ghost ui-btn-sm">
              退出搜索
            </button>
          </div>
        )}
        <span className="text-xs tabular-nums text-slate-400" aria-live="polite">
          {loading ? "加载中…" : `共 ${total} 个问题`}
        </span>
      </div>

      {/* 问题列表 */}
      <div className="mt-2.5 space-y-3">
        {error && <p className="ui-notice ui-notice-danger">{error}</p>}

        {loading && (
          <div className="qa-list" aria-busy="true">
            <QuestionCardSkeleton />
            <QuestionCardSkeleton />
            <QuestionCardSkeleton />
          </div>
        )}

        {!loading && questions.length === 0 && (
          <div className="qa-card flex flex-col items-center px-6 py-14 text-center">
            <BookOpenIcon size={22} className="text-slate-300" />
            <p className="mt-3 max-w-sm text-sm text-slate-600">{emptyHint}</p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {!user ? (
                <Link href="/login" className="ui-btn ui-btn-primary">
                  去登录
                </Link>
              ) : (
                <>
                  {(appliedQ || tagId || classId) && (
                    <button type="button" onClick={resetFilters} className="ui-btn ui-btn-secondary">
                      重置筛选
                    </button>
                  )}
                  {user.role !== "admin" && !archived && !draftCourse && courses.length > 0 && (
                    <Link href={askHref} className="ui-btn ui-btn-primary">
                      <PlusIcon size={15} />
                      提一个问题
                    </Link>
                  )}
                  {user.role === "student" && courses.length === 0 && (
                    <Link href="/join" className="ui-btn ui-btn-primary">
                      用邀请码加入课程
                    </Link>
                  )}
                </>
              )}
            </div>
          </div>
        )}

        {!loading && questions.length > 0 && (
          <div className="qa-list">
            {questions.map((q) => (
              <QuestionCard key={q.id} question={q} />
            ))}
          </div>
        )}

        {total > 20 && (
          <nav aria-label="分页" className="flex items-center justify-center gap-2 pt-2 text-sm">
            <button
              type="button"
              className="ui-btn ui-btn-secondary"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeftIcon size={15} />
              上一页
            </button>
            <span className="px-2 text-xs tabular-nums text-slate-500">
              第 {page} / {Math.max(1, Math.ceil(total / 20))} 页
            </span>
            <button
              type="button"
              className="ui-btn ui-btn-secondary"
              disabled={page >= Math.ceil(total / 20)}
              onClick={() => setPage((p) => p + 1)}
            >
              下一页
              <ChevronRightIcon size={15} />
            </button>
          </nav>
        )}
      </div>
    </div>
  );
}
