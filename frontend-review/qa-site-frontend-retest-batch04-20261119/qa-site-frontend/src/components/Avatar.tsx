import { cn, initials } from "@/lib/utils";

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
  const dim = size === "sm" ? "h-7 w-7 text-xs" : size === "lg" ? "h-12 w-12 text-lg" : "h-9 w-9 text-sm";
  if (anonymous) {
    return (
      <span
        className={cn(
          "inline-flex shrink-0 items-center justify-center rounded-full bg-slate-200 font-medium text-slate-500",
          dim,
        )}
        title="匿名同学"
      >
        匿
      </span>
    );
  }
  if (src) {
    // 头像可能是本地 objectURL 或日后的 CDN 地址，用 <img> 避免 next/image 域名限制
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={src} alt={name ?? "头像"} className={cn("shrink-0 rounded-full object-cover", dim)} />
    );
  }
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full bg-indigo-100 font-semibold text-indigo-700",
        dim,
      )}
    >
      {initials(name)}
    </span>
  );
}
