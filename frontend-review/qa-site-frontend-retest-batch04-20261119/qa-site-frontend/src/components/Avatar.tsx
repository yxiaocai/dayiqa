import { cn, initials } from "@/lib/utils";

const AVATAR_PALETTE = [
  "bg-indigo-100 text-indigo-700 ring-indigo-200/70",
  "bg-sky-100 text-sky-700 ring-sky-200/70",
  "bg-emerald-100 text-emerald-700 ring-emerald-200/70",
  "bg-violet-100 text-violet-700 ring-violet-200/70",
  "bg-amber-100 text-amber-800 ring-amber-200/70",
  "bg-rose-100 text-rose-700 ring-rose-200/70",
];

function colorFor(name?: string | null): string {
  if (!name) return AVATAR_PALETTE[0];
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  return AVATAR_PALETTE[hash % AVATAR_PALETTE.length];
}

export function Avatar({
  name,
  src,
  size = "md",
  anonymous = false,
}: {
  name?: string | null;
  src?: string | null;
  size?: "sm" | "md" | "lg";
  anonymous?: boolean;
}) {
  const dim =
    size === "sm"
      ? "h-7 w-7 text-xs"
      : size === "lg"
        ? "h-12 w-12 text-lg"
        : "h-9 w-9 text-sm";

  if (anonymous) {
    return (
      <span
        className={cn(
          "inline-flex shrink-0 items-center justify-center rounded-full bg-slate-200/90 font-medium text-slate-600 ring-1 ring-inset ring-slate-300/60",
          dim,
        )}
        title="匿名同学"
      >
        匿
      </span>
    );
  }
  if (src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={name ?? "头像"}
        className={cn("shrink-0 rounded-full object-cover ring-1 ring-slate-200", dim)}
      />
    );
  }
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full font-semibold ring-1 ring-inset",
        colorFor(name),
        dim,
      )}
    >
      {initials(name)}
    </span>
  );
}
