"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { NotificationBell } from "@/components/NotificationBell";
import { Avatar } from "@/components/Avatar";
import { cn, ROLE_LABEL } from "@/lib/utils";

export function Navbar() {
  const pathname = usePathname();
  const { user, ready } = useAuth();
  const [open, setOpen] = useState(false);

  const links: { href: string; label: string }[] = [];
  if (!user || user.role !== "admin") {
    links.push({ href: "/", label: "问题" });
  }
  if (user?.role === "student" || user?.role === "teacher") {
    links.push({ href: "/ask", label: "提问" });
  }
  if (user?.role === "student") {
    links.push({ href: "/join", label: "加入课程" });
  }
  if (user?.role === "teacher") {
    links.push({ href: "/teacher", label: "老师工作台" });
  }
  if (user?.role === "admin") {
    links.push({ href: "/admin", label: "管理后台" });
  }
  if (user) {
    links.push({ href: "/me", label: "我的" });
  }

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/90 backdrop-blur">
      <div className="mx-auto flex h-14 min-w-0 max-w-6xl items-center gap-2 px-3 sm:gap-3 sm:px-4">
        <Link href={user?.role === "admin" ? "/admin" : "/"} className="flex min-w-0 shrink-0 items-center gap-2 font-semibold text-slate-900">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-sm text-white">问</span>
          <span className="hidden truncate sm:inline">师生答疑</span>
        </Link>
        <nav className="ml-2 hidden min-w-0 items-center gap-1 md:flex">
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className={cn(
                "inline-flex h-11 items-center rounded-md px-3 text-sm font-medium",
                pathname === l.href || (l.href !== "/" && pathname.startsWith(l.href))
                  ? "bg-indigo-50 text-indigo-700"
                  : "text-slate-600 hover:bg-slate-100",
              )}
            >
              {l.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex min-w-0 items-center gap-1">
          {user && user.role !== "admin" && <NotificationBell />}
          {user?.role === "admin" && <NotificationBell />}
          {!ready ? (
            <span className="hidden h-8 w-24 rounded-full bg-slate-100 sm:block" />
          ) : user ? (
            <Link href="/me" className="flex min-h-11 min-w-0 items-center gap-2 rounded-full py-1 pl-1 pr-2 hover:bg-slate-100">
              <Avatar name={user.displayName} src={user.avatarUrl} size="sm" />
              <span className="hidden min-w-0 truncate text-sm text-slate-700 sm:inline">
                {user.displayName}
                <span className="ml-1 text-xs text-slate-400">{ROLE_LABEL[user.role]}</span>
              </span>
            </Link>
          ) : (
            <Link
              href="/login"
              className="inline-flex h-11 items-center rounded-lg bg-indigo-600 px-3 text-sm font-medium text-white"
            >
              登录
            </Link>
          )}
          <button
            type="button"
            className="ml-1 flex h-11 w-11 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 md:hidden"
            aria-label="菜单"
            onClick={() => setOpen((v) => !v)}
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path strokeLinecap="round" d="M4 7h16M4 12h16M4 17h16" />
            </svg>
          </button>
        </div>
      </div>
      {open && (
        <nav className="border-t border-slate-100 bg-white px-3 py-2 md:hidden">
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              onClick={() => setOpen(false)}
              className={cn(
                "flex min-h-11 items-center rounded-md px-3 text-sm",
                pathname === l.href ? "bg-indigo-50 text-indigo-700" : "text-slate-700",
              )}
            >
              {l.label}
            </Link>
          ))}
        </nav>
      )}
    </header>
  );
}
