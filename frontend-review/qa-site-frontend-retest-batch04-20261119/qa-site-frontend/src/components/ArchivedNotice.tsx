import { ArchiveIcon, AlertTriangleIcon } from "@/components/Icons";

export function ArchivedNotice({ className = "" }: { className?: string }) {
  return (
    <div
      className={`flex items-center gap-2.5 rounded-xl border border-amber-200/90 bg-amber-50/90 px-3.5 py-2.5 text-sm text-amber-900 ${className}`.trim()}
    >
      <ArchiveIcon size={16} className="shrink-0 text-amber-600" />
      <span>课程已归档，只读</span>
    </div>
  );
}

export function DraftNotice({ className = "" }: { className?: string }) {
  return (
    <div
      className={`flex items-center gap-2.5 rounded-xl border border-amber-200/90 bg-amber-50/90 px-3.5 py-2.5 text-sm text-amber-900 ${className}`.trim()}
    >
      <AlertTriangleIcon size={16} className="shrink-0 text-amber-600" />
      <span>课程未发布，暂不能提问/回答</span>
    </div>
  );
}
