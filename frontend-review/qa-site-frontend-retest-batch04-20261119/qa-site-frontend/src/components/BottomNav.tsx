"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { useNotifications } from "@/context/NotificationContext";
import {
  BellIcon,
  GraduationCapIcon,
  HomeIcon,
  PlusIcon,
  ShieldIcon,
  UserIcon,
} from "@/components/Icons";
import { cn } from "@/lib/utils";

export function BottomNav() {
  const pathname = usePathname();
  const { user, ready } = useAuth();
  const { unreadCount } = useNotifications();
  if (!ready) return null;

  const notify = { href: "/notifications", label: "通知", icon: <BellIcon size={20} />, badge: unreadCount };
  const me = { href: "/me", label: "我的", icon: <UserIcon size={20} /> };
  const items: { href: string; label: string; icon: React.ReactNode; badge?: number }[] = !user
    ? [
        { href: "/", label: "问题", icon: <HomeIcon size={20} /> },
        { href: "/login", label: "登录", icon: <UserIcon size={20} /> },
      ]
    : user.role === "admin"
      ? [{ href: "/admin", label: "后台", icon: <ShieldIcon size={20} /> }, notify, me]
      : user.role === "teacher"
        ? [
            { href: "/", label: "问题", icon: <HomeIcon size={20} /> },
            { href: "/teacher", label: "工作台", icon: <GraduationCapIcon size={20} /> },
            { href: "/ask", label: "提问", icon: <PlusIcon size={20} /> },
            notify,
            me,
          ]
        : [
            { href: "/", label: "问题", icon: <HomeIcon size={20} /> },
            { href: "/ask", label: "提问", icon: <PlusIcon size={20} /> },
            notify,
            me,
          ];

  return (
    <nav
      aria-label="底部导航"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border)] bg-white/[0.97] md:hidden"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <ul className="mx-auto flex max-w-lg">
        {items.map((item) => {
          const active = pathname === item.href || (item.href !== "/" && pathname.startsWith(item.href));
          const badge = item.badge && item.badge > 0 ? item.badge : 0;
          return (
            <li key={item.href} className="min-w-0 flex-1">
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                aria-label={badge ? `${item.label}，${badge} 条未读` : undefined}
                className={cn(
                  "relative flex h-14 flex-col items-center justify-center gap-0.5 px-0.5 text-[11px] font-medium transition-colors",
                  active ? "text-indigo-700" : "text-slate-500 active:text-slate-900",
                )}
              >
                <span className="relative inline-flex items-center justify-center">
                  {item.icon}
                  {badge ? (
                    <span
                      aria-hidden="true"
                      className="absolute -right-2 -top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-semibold leading-none text-white ring-2 ring-white"
                    >
                      {badge > 9 ? "9+" : badge}
                    </span>
                  ) : null}
                </span>
                <span className="max-w-full truncate">{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
