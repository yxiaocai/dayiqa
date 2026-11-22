"use client";

import Link from "next/link";
import { useAuth } from "@/context/AuthContext";
import type { GlobalRole } from "@/lib/types";

export function RoleGuard({
  roles,
  children,
  hint,
}: {
  roles: GlobalRole[];
  children: React.ReactNode;
  hint?: string;
}) {
  const { user, ready } = useAuth();

  if (!ready) {
    return <div className="mx-auto max-w-6xl px-4 py-16 text-sm text-slate-500">加载中…</div>;
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <h1 className="text-xl font-semibold text-slate-900">请先登录</h1>
        <p className="mt-2 text-sm text-slate-500">{hint ?? "登录后即可访问该页面。"}</p>
        <Link
          href="/login"
          className="mt-6 inline-flex rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
        >
          去登录
        </Link>
      </div>
    );
  }

  if (!roles.includes(user.role)) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <h1 className="text-xl font-semibold text-slate-900">没有访问权限</h1>
        <p className="mt-2 text-sm text-slate-500">该页面仅对{roles.map(roleLabel).join("、")}开放。</p>
        <Link href="/" className="mt-6 inline-flex text-sm font-medium text-indigo-600 hover:underline">
          返回问题列表
        </Link>
      </div>
    );
  }

  return <>{children}</>;
}

function roleLabel(role: GlobalRole) {
  return role === "teacher" ? "老师" : role === "admin" ? "管理员" : "学生";
}
