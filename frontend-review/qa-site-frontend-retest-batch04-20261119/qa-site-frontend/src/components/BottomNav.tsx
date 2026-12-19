"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { useNotifications } from "@/context/NotificationContext";
import { BellIcon, HomeIcon, PlusIcon, ShieldIcon, UserIcon } from "@/components/Icons";
import { cn } from "@/lib/utils";

export function BottomNav() {
  const pathname = usePathname();
  const { user, ready } = useAuth();
  const { unreadCount } = useNotifications();
  if (!ready) return null;

  const items: { href: string; label: string; icon: React.ReactNode; badge?: number }[] = !user
    ? [
        { href: "/", label: "问题", icon: <HomeIcon size={19} /> },
        { href: "/login", label: "登录", icon: <UserIcon size={19} /> },
      ]
    : user.role === "admin"
      ? [
          { href: "/admin", label: "后台", icon: <ShieldIcon size={19} /> },
          { href: "/notifications", label: "通知", icon: <BellIcon size={19} />, badge: unreadCount },
          { href: "/me", label: "我的", icon: <UserIcon size={19} /> },
        ]
      : [
          { href: "/", label: "问题", icon: <HomeIcon size={19} /> },
          { href: "/ask", label: "提问", icon: <PlusIcon size={19} /> },
          { href: "/notifications", label: "通知", icon: <BellIcon size={19} />, badge: unreadCount },
          { href: "/me", label: "我的", icon: <UserIcon size={19} /> },
        ];

  return (
    <nav
      aria-label="底部导航"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/90 bg-white/95 shadow-[0_-4px_16px_-8px_rgba(15,23,42,0.12)] backdrop-blur-md md:hidden"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <ul className="mx-auto flex max-w-6xl">
        {items.map((item) => {
          const active =
            pathname === item.href || (item.href !== "/" && pathname.startsWith(item.href));
          return (
            <li key={item.href} className="min-w-0 flex-1">
              <Link
                href={item.href}
                className={cn(
                  "relative flex h-14 min-h-11 flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-medium transition-colors",
                  active ? "text-indigo-700" : "text-slate-500 hover:text-slate-800",
                )}
              >
                <span className="relative inline-flex items-center justify-center">
                  {item.icon}
                  {item.badge && item.badge > 0 ? (
                    <span className="absolute -right-2.5 -top-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-semibold leading-none text-white ring-2 ring-white">
                      {item.badge > 9 ? "9+" : item.badge}
                    </span>
                  ) : null}
                </span>
                <span className="truncate">{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
