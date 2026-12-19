import { cn, initials } from "@/lib/utils";

// 低饱和的同色系头像底色，只用于区分人，不承担语义。
const AVATAR_PALETTE = [
  "bg-indigo-50 text-indigo-700",
  "bg-slate-100 text-slate-700",
  "bg-[#eef4f2] text-[#2f5d50]",
  "bg-[#f3f0f7] text-[#4c3f68]",
  "bg-[#f6f2ea] text-[#6b5326]",
  "bg-[#eef2f7] text-[#334a66]",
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
      ? "h-6 w-6 text-[11px]"
      : size === "lg"
        ? "h-12 w-12 text-base"
        : "h-8 w-8 text-[13px]";

  // 头像旁总会显示姓名，头像本身对读屏软件隐藏，避免读成「小小李」。
  if (anonymous) {
    return (
      <span
        aria-hidden="true"
        className={cn(
          "inline-flex shrink-0 select-none items-center justify-center rounded-full bg-slate-100 font-medium text-slate-500",
          dim,
        )}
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
        alt=""
        aria-hidden="true"
        className={cn("shrink-0 rounded-full object-cover ring-1 ring-black/5", dim)}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex shrink-0 select-none items-center justify-center rounded-full font-medium",
        colorFor(name),
        dim,
      )}
    >
      {initials(name)}
    </span>
  );
}
