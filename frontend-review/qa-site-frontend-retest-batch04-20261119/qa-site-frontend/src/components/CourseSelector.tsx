"use client";

import type { ClassGroup, Course } from "@/lib/types";
import { UNASSIGNED_CLASS_ID } from "@/lib/types";
import { ChevronDownIcon } from "@/components/Icons";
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
  compact = false,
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
  /** 紧凑模式：标签仅供读屏软件使用，选项文字本身说明含义。 */
  compact?: boolean;
}) {
  const filteredClasses = courseId ? classes.filter((c) => c.courseId === courseId) : [];
  return (
    <div className={cn("flex w-full min-w-0 flex-col gap-2 sm:flex-row", className)}>
      <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs font-medium text-slate-500">
        <span className={cn(compact && "sr-only")}>课程</span>
        <div className="relative">
          <select
            required={required}
            value={courseId}
            onChange={(e) => onCourseChange(e.target.value)}
            className="ui-input appearance-none pr-9"
          >
            {allowAll && <option value="">全部课程</option>}
            {!allowAll && <option value="">请选择课程</option>}
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.status === "archived"
                  ? `${c.name}（已归档）`
                  : c.status === "draft"
                    ? `${c.name}（未发布）`
                    : c.name}
              </option>
            ))}
          </select>
          <ChevronDownIcon
            size={15}
            className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
          />
        </div>
      </label>
      {onClassChange && (
        <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs font-medium text-slate-500">
          <span className={cn(compact && "sr-only")}>班级</span>
          <div className="relative">
            <select
              value={classId ?? ""}
              onChange={(e) => onClassChange(e.target.value)}
              disabled={!courseId}
              title={!courseId ? "请先选择课程" : undefined}
              className="ui-input appearance-none pr-9 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400"
            >
              <option value="">{allowAll ? "全部班级" : "未分班"}</option>
              {allowAll && <option value={UNASSIGNED_CLASS_ID}>未分班</option>}
              {filteredClasses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <ChevronDownIcon
              size={15}
              className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
            />
          </div>
        </label>
      )}
    </div>
  );
}
