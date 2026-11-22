export function ArchivedNotice({ className = "" }: { className?: string }) {
  return (
    <p className={`rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 ${className}`.trim()}>
      课程已归档，只读
    </p>
  );
}
