"use client";

import type { ClassGroup, Course } from "@/lib/types";
import { UNASSIGNED_CLASS_ID } from "@/lib/types";
import { cn } from "@/lib/utils";

export function CourseSelector({
  courses,
  classes = [],
  courseId,
  classId,
  onCourseChange,
  onClassChange,
  allowAll = true,
  required = false,
  className,
}: {
  courses: Course[];
  classes?: ClassGroup[];
  courseId: string;
  classId?: string;
  onCourseChange: (courseId: string) => void;
  onClassChange?: (classId: string) => void;
  allowAll?: boolean;
  required?: boolean;
  className?: string;
}) {
  const filteredClasses = courseId ? classes.filter((c) => c.courseId === courseId) : [];
  return (
    <div className={cn("flex w-full min-w-0 flex-col gap-2 sm:flex-row", className)}>
      <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs font-medium text-slate-600">
        课程
        <select
          required={required}
          value={courseId}
          onChange={(e) => onCourseChange(e.target.value)}
          className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
        >
          {allowAll && <option value="">全部课程</option>}
          {!allowAll && <option value="">请选择课程</option>}
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.status === "archived" ? `${c.name}（已归档）` : c.status === "draft" ? `${c.name}（未发布）` : c.name}
            </option>
          ))}
        </select>
      </label>
      {onClassChange && (
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs font-medium text-slate-600">
          班级
          <select
            value={classId ?? ""}
            onChange={(e) => onClassChange(e.target.value)}
            disabled={!courseId}
            className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-50 disabled:text-slate-400"
          >
            <option value="">{allowAll ? "全部班级" : "未分班"}</option>
            {allowAll && (
              <option value={UNASSIGNED_CLASS_ID}>未分班</option>
            )}
            {filteredClasses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
}
