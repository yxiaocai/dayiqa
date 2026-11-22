import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginPage } from "@/components/pages/LoginPage";

export const metadata: Metadata = { title: "登录" };

export default function Page() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-lg px-4 py-16 text-sm text-slate-400">加载中…</div>}>
      <LoginPage />
    </Suspense>
  );
}
