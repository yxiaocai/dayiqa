"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { cn } from "@/lib/utils";

export function BottomNav() {
  const pathname = usePathname();
  const { user, ready } = useAuth();
  if (!ready) return null;

  const items =
    !user
      ? [
          { href: "/", label: "问题" },
          { href: "/login", label: "登录" },
        ]
      : user.role === "admin"
        ? [
            { href: "/admin", label: "后台" },
            { href: "/notifications", label: "通知" },
            { href: "/me", label: "我的" },
          ]
        : [
            { href: "/", label: "问题" },
            { href: "/ask", label: "提问" },
            { href: "/notifications", label: "通知" },
            { href: "/me", label: "我的" },
          ];

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur md:hidden"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <ul className="mx-auto flex max-w-6xl">
        {items.map((item) => {
          const active = pathname === item.href || (item.href !== "/" && pathname.startsWith(item.href));
          return (
            <li key={item.href} className="min-w-0 flex-1">
              <Link
                href={item.href}
                className={cn(
                  "flex h-12 min-h-11 items-center justify-center px-1 text-sm font-medium",
                  active ? "text-indigo-700" : "text-slate-600",
                )}
              >
                <span className="truncate">{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
