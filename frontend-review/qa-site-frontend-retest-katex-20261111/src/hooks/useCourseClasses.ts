"use client";

import { useEffect, useState } from "react";
import type { ClassGroup } from "@/lib/types";
import { listClasses } from "@/lib/api";

/**
 * 选中课程后拉取班级列表。没有选课程、或结果还不是当前课程的，返回空数组（由 courseId 推导，
 * 不在 effect 里同步 setState）。拉取失败按「没有班级」处理。
 */
export function useCourseClasses(courseId: string): ClassGroup[] {
  const [loaded, setLoaded] = useState<{ courseId: string; list: ClassGroup[] }>({ courseId: "", list: [] });

  useEffect(() => {
    if (!courseId) return;
    let cancelled = false;
    listClasses(courseId)
      .then((res) => {
        if (!cancelled) setLoaded({ courseId, list: res.data });
      })
      .catch(() => {
        if (!cancelled) setLoaded({ courseId, list: [] });
      });
    return () => {
      cancelled = true;
    };
  }, [courseId]);

  return courseId && loaded.courseId === courseId ? loaded.list : [];
}
