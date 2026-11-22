import type { Metadata } from "next";
import { Suspense } from "react";
import { MePage } from "@/components/pages/MePage";

export const metadata: Metadata = { title: "个人中心" };

export default function Page() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-4xl px-4 py-16 text-sm text-slate-400">加载中…</div>}>
      <MePage />
    </Suspense>
  );
}
