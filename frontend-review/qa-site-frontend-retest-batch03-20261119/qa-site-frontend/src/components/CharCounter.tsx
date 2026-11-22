import { charCount } from "@/lib/utils";

export function CharCounter({ value, max }: { value: string; max: number }) {
  const n = charCount(value);
  return (
    <span className={`text-xs tabular-nums ${n > max ? "text-rose-600" : "text-slate-400"}`}>
      {n}/{max}
    </span>
  );
}
