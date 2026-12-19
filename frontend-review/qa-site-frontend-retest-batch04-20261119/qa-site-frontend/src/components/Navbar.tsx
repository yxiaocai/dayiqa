"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { NotificationBell } from "@/components/NotificationBell";
import { Avatar } from "@/components/Avatar";
import {
  BookOpenIcon,
  GraduationCapIcon,
  HomeIcon,
  KeyIcon,
  PlusIcon,
  ShieldIcon,
  UserIcon,
  XIcon,
} from "@/components/Icons";
import { cn, ROLE_LABEL } from "@/lib/utils";

export function Navbar() {
  const pathname = usePathname();
  const { user, ready } = useAuth();
  const [open, setOpen] = useState(false);

  const links: { href: string; label: string; icon: React.ReactNode; highlight?: boolean }[] = [];
  if (!user || user.role !== "admin") {
    links.push({ href: "/", label: "问题", icon: <HomeIcon size={16} /> });
  }
  if (user?.role === "student" || user?.role === "teacher") {
    links.push({ href: "/ask", label: "提问", icon: <PlusIcon size={16} />, highlight: true });
  }
  if (user?.role === "student") {
    links.push({ href: "/join", label: "加入课程", icon: <KeyIcon size={16} /> });
  }
  if (user?.role === "teacher") {
    links.push({ href: "/teacher", label: "老师工作台", icon: <GraduationCapIcon size={16} /> });
  }
  if (user?.role === "admin") {
    links.push({ href: "/admin", label: "管理后台", icon: <ShieldIcon size={16} /> });
  }
  if (user) {
    links.push({ href: "/me", label: "我的", icon: <UserIcon size={16} /> });
  }

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/88 backdrop-blur-md">
      <div className="mx-auto flex h-15 min-w-0 max-w-6xl items-center gap-2 px-3 sm:gap-3 sm:px-5">
        <Link
          href={user?.role === "admin" ? "/admin" : "/"}
          className="group flex min-w-0 shrink-0 items-center gap-2.5 font-semibold text-slate-900"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-sm shadow-indigo-600/20 transition-transform group-hover:scale-[1.03]">
            <BookOpenIcon size={18} />
          </span>
          <span className="hidden truncate text-[15px] tracking-tight sm:inline">师生答疑</span>
        </Link>

        <nav className="ml-3 hidden min-w-0 items-center gap-1 md:flex" aria-label="主导航">
          {links.map((l) => {
            const active =
              pathname === l.href || (l.href !== "/" && pathname.startsWith(l.href));
            return (
              <Link
                key={l.href}
                href={l.href}
                className={cn(
                  "inline-flex h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-medium transition-colors",
                  active
                    ? "bg-indigo-50 text-indigo-700"
                    : l.highlight
                      ? "text-indigo-700 hover:bg-indigo-50/70"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900",
                )}
              >
                <span className={cn(active ? "text-indigo-600" : "text-slate-400")}>{l.icon}</span>
                <span>{l.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="ml-auto flex min-w-0 items-center gap-1.5">
          {user && <NotificationBell />}
          {!ready ? (
            <span className="hidden h-9 w-28 animate-pulse rounded-full bg-slate-100 sm:block" />
          ) : user ? (
            <Link
              href="/me"
              className="flex min-h-10 min-w-0 items-center gap-2 rounded-full border border-transparent py-1 pl-1 pr-2.5 transition-colors hover:border-slate-200 hover:bg-slate-50"
            >
              <Avatar name={user.displayName} src={user.avatarUrl} size="sm" />
              <span className="hidden min-w-0 items-center gap-1.5 sm:inline-flex">
                <span className="max-w-[7.5rem] truncate text-sm font-medium text-slate-800">
                  {user.displayName}
                </span>
                <span
                  className={cn(
                    "shrink-0 rounded-full px-1.5 py-0.5 text-[11px] font-medium",
                    user.role === "admin"
                      ? "bg-amber-50 text-amber-700"
                      : user.role === "teacher"
                        ? "bg-indigo-50 text-indigo-700"
                        : "bg-slate-100 text-slate-600",
                  )}
                >
                  {ROLE_LABEL[user.role]}
                </span>
              </span>
            </Link>
          ) : (
            <Link
              href="/login"
              className="inline-flex h-10 items-center rounded-xl bg-indigo-600 px-4 text-sm font-medium text-white shadow-xs transition-colors hover:bg-indigo-700"
            >
              登录
            </Link>
          )}
          <button
            type="button"
            className="ml-0.5 flex h-10 w-10 items-center justify-center rounded-xl text-slate-600 transition-colors hover:bg-slate-100 md:hidden"
            aria-label={open ? "关闭菜单" : "打开菜单"}
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? (
              <XIcon size={20} />
            ) : (
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.9">
                <path strokeLinecap="round" d="M4 7h16M4 12h16M4 17h16" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {open && (
        <nav
          aria-label="移动端菜单"
          className="border-t border-slate-100 bg-white px-3 py-2 shadow-sm md:hidden"
        >
          <div className="space-y-0.5">
            {links.map((l) => {
              const active =
                pathname === l.href || (l.href !== "/" && pathname.startsWith(l.href));
              return (
                <Link
                  key={l.href}
                  href={l.href}
                  onClick={() => setOpen(false)}
                  className={cn(
                    "flex min-h-11 items-center gap-2.5 rounded-xl px-3 text-sm font-medium transition-colors",
                    active ? "bg-indigo-50 text-indigo-700" : "text-slate-700 hover:bg-slate-50",
                  )}
                >
                  <span className={active ? "text-indigo-600" : "text-slate-400"}>{l.icon}</span>
                  <span>{l.label}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      )}
    </header>
  );
}
