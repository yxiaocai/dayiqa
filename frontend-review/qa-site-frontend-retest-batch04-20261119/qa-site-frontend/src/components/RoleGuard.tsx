"use client";

import Link from "next/link";
import { useAuth } from "@/context/AuthContext";
import { LockIcon, ShieldIcon } from "@/components/Icons";
import { DetailPageSkeleton } from "@/components/Skeleton";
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
    return <DetailPageSkeleton />;
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <div className="qa-card p-8">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
            <LockIcon size={22} />
          </span>
          <h1 className="mt-4 text-xl font-bold text-slate-900">请先登录</h1>
          <p className="mt-2 text-sm text-slate-500">{hint ?? "登录后即可访问该页面。"}</p>
          <Link
            href="/login"
            className="mt-6 inline-flex h-11 items-center rounded-xl bg-indigo-600 px-6 text-sm font-medium text-white shadow-sm shadow-indigo-600/20 hover:bg-indigo-700"
          >
            去登录
          </Link>
        </div>
      </div>
    );
  }

  if (!roles.includes(user.role)) {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <div className="qa-card p-8">
          <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
            <ShieldIcon size={22} />
          </span>
          <h1 className="mt-4 text-xl font-bold text-slate-900">没有访问权限</h1>
          <p className="mt-2 text-sm text-slate-500">
            该页面仅对{roles.map(roleLabel).join("、")}开放。
          </p>
          <Link
            href={user.role === "admin" ? "/admin" : "/"}
            className="mt-6 inline-flex h-11 items-center rounded-xl border border-slate-200 bg-white px-5 text-sm font-medium text-indigo-600 hover:bg-indigo-50/60"
          >
            {user.role === "admin" ? "返回管理后台" : "返回问题列表"}
          </Link>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}

function roleLabel(role: GlobalRole) {
  return role === "teacher" ? "老师" : role === "admin" ? "管理员" : "学生";
}
