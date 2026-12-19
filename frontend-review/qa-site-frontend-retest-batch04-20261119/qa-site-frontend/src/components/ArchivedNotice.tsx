import { ArchiveIcon, AlertTriangleIcon } from "@/components/Icons";

export function ArchivedNotice({ className = "" }: { className?: string }) {
  return (
    <div role="status" className={`ui-notice ${className}`.trim()}>
      <ArchiveIcon size={15} className="mt-0.5 shrink-0 text-slate-500" />
      <span>课程已归档，只读</span>
    </div>
  );
}

export function DraftNotice({ className = "" }: { className?: string }) {
  return (
    <div role="status" className={`ui-notice ui-notice-warning ${className}`.trim()}>
      <AlertTriangleIcon size={15} className="mt-0.5 shrink-0 text-amber-600" />
      <span>课程未发布，暂不能提问/回答</span>
    </div>
  );
}
