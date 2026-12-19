import { cn } from "@/lib/utils";

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cn("animate-pulse rounded-md bg-slate-200/60", className)} />;
}

/** 与 QuestionCard 同结构；放进 `.qa-list` 时同样以细线分隔。 */
export function QuestionCardSkeleton() {
  return (
    <div className="qa-card px-4 py-4 sm:px-5">
      <div className="flex items-start gap-4">
        <div className="hidden w-[4.25rem] shrink-0 flex-col gap-1.5 sm:flex">
          <Skeleton className="h-12 w-full rounded-lg" />
          <Skeleton className="mx-auto h-3 w-8" />
        </div>
        <div className="min-w-0 flex-1 space-y-2.5">
          <Skeleton className="h-5 w-3/4" />
          <Skeleton className="h-3.5 w-full" />
          <div className="flex items-center justify-between gap-4 pt-0.5">
            <Skeleton className="h-3.5 w-40" />
            <Skeleton className="h-3.5 w-24" />
          </div>
        </div>
      </div>
    </div>
  );
}

export function DetailPageSkeleton() {
  return (
    <div className="mx-auto w-full max-w-3xl space-y-4 px-4 py-6 sm:px-6">
      <Skeleton className="h-4 w-24" />
      <div className="space-y-4 border-b border-slate-200 pb-6">
        <Skeleton className="h-7 w-4/5" />
        <Skeleton className="h-4 w-56" />
        <div className="space-y-2.5 pt-2">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-11/12" />
          <Skeleton className="h-4 w-3/4" />
        </div>
      </div>
      <div className="qa-card space-y-3 p-5">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-5/6" />
      </div>
    </div>
  );
}

export function ListRowSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="qa-list">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="px-4 py-3.5">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-2">
              <Skeleton className="h-3.5 w-1/3" />
              <Skeleton className="h-4 w-3/4" />
            </div>
            <Skeleton className="h-8 w-16 shrink-0 rounded-lg" />
          </div>
        </div>
      ))}
    </div>
  );
}
