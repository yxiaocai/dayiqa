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

function isActive(pathname: string, href: string) {
  return pathname === href || (href !== "/" && pathname.startsWith(href));
}

export function Navbar() {
  const pathname = usePathname();
  const { user, ready } = useAuth();
  const [open, setOpen] = useState(false);
  const canAsk = user?.role === "student" || user?.role === "teacher";

  const links: { href: string; label: string; icon: React.ReactNode; desktop?: boolean }[] = [];
  if (!user || user.role !== "admin") {
    links.push({ href: "/", label: "问题", icon: <HomeIcon size={16} />, desktop: true });
  }
  if (canAsk) {
    // 桌面端以右侧主按钮呈现，这里只用于移动端菜单。
    links.push({ href: "/ask", label: "提问", icon: <PlusIcon size={16} /> });
  }
  if (user?.role === "student") {
    links.push({ href: "/join", label: "加入课程", icon: <KeyIcon size={16} />, desktop: true });
  }
  if (user?.role === "teacher") {
    links.push({ href: "/teacher", label: "老师工作台", icon: <GraduationCapIcon size={16} />, desktop: true });
  }
  if (user?.role === "admin") {
    links.push({ href: "/admin", label: "管理后台", icon: <ShieldIcon size={16} />, desktop: true });
  }
  if (user) {
    links.push({ href: "/me", label: "我的", icon: <UserIcon size={16} />, desktop: true });
  }

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--border)] bg-white">
      <div className="mx-auto flex h-14 min-w-0 max-w-6xl items-center gap-2 px-3 sm:gap-3 sm:px-6">
        <Link
          href={user?.role === "admin" ? "/admin" : "/"}
          className="flex min-w-0 shrink-0 items-center gap-2 rounded-md font-semibold text-slate-900"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600 text-white">
            <BookOpenIcon size={15} />
          </span>
          <span className="text-[15px] tracking-tight">师生答疑</span>
        </Link>

        <nav className="ml-5 hidden min-w-0 items-center gap-0.5 md:flex" aria-label="主导航">
          {links
            .filter((l) => l.desktop)
            .map((l) => {
              const active = isActive(pathname, l.href);
              return (
                <Link
                  key={l.href}
                  href={l.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "inline-flex h-8 items-center rounded-md px-3 text-sm font-medium transition-colors",
                    active
                      ? "bg-slate-100 text-slate-900"
                      : "text-slate-500 hover:bg-slate-50 hover:text-slate-900",
                  )}
                >
                  {l.label}
                </Link>
              );
            })}
        </nav>

        <div className="ml-auto flex min-w-0 items-center gap-1">
          {canAsk && (
            <Link href="/ask" className="ui-btn ui-btn-primary ui-btn-sm mr-1.5 hidden md:inline-flex">
              <PlusIcon size={15} />
              提问
            </Link>
          )}
          {user && <NotificationBell />}
          {!ready ? (
            <span className="hidden h-8 w-24 animate-pulse rounded-md bg-slate-100 sm:block" />
          ) : user ? (
            <Link
              href="/me"
              aria-label={`${user.displayName}（${ROLE_LABEL[user.role]}），个人中心`}
              className="flex h-9 min-w-0 items-center gap-2 rounded-md px-1.5 transition-colors hover:bg-slate-50"
            >
              <Avatar name={user.displayName} src={user.avatarUrl} size="sm" />
              <span className="hidden min-w-0 items-baseline gap-1.5 sm:inline-flex">
                <span className="max-w-[7.5rem] truncate text-sm font-medium text-slate-800">
                  {user.displayName}
                </span>
                <span className="shrink-0 text-xs text-slate-400">{ROLE_LABEL[user.role]}</span>
              </span>
            </Link>
          ) : (
            <Link href="/login" className="ui-btn ui-btn-primary ui-btn-sm">
              登录
            </Link>
          )}
          <button
            type="button"
            className="flex h-9 w-9 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 md:hidden"
            aria-label={open ? "关闭菜单" : "打开菜单"}
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? (
              <XIcon size={19} />
            ) : (
              <svg viewBox="0 0 24 24" className="h-[19px] w-[19px]" fill="none" stroke="currentColor" strokeWidth="1.85" aria-hidden="true">
                <path strokeLinecap="round" d="M4 7h16M4 12h16M4 17h16" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {open && (
        <nav aria-label="移动端菜单" className="border-t border-[var(--divider)] bg-white px-2 py-1.5 md:hidden">
          {links.map((l) => {
            const active = isActive(pathname, l.href);
            return (
              <Link
                key={l.href}
                href={l.href}
                aria-current={active ? "page" : undefined}
                onClick={() => setOpen(false)}
                className={cn(
                  "flex min-h-11 items-center gap-3 rounded-md px-3 text-sm font-medium transition-colors",
                  active ? "bg-slate-100 text-slate-900" : "text-slate-600 hover:bg-slate-50",
                )}
              >
                <span className={active ? "text-indigo-600" : "text-slate-400"}>{l.icon}</span>
                {l.label}
              </Link>
            );
          })}
        </nav>
      )}
    </header>
  );
}
