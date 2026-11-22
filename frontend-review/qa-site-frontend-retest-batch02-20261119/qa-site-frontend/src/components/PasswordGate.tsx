"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { getAccessToken } from "@/lib/session";
import { PASSWORD_CHANGE_EVENT, SESSION_EXPIRED_EVENT } from "@/lib/api/client";
import { LOGIN_REASON_PASSWORD_CHANGE, consumeLoginReason, peekLoginReason } from "@/lib/auth-hint";

const ADMIN_ALLOWED = ["/admin", "/account/password", "/me", "/notifications", "/login"];

export function PasswordGate({ children }: { children: React.ReactNode }) {
  const { user, ready } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (!ready) return;
    const reason = peekLoginReason();
    if (!user) {
      if (reason === LOGIN_REASON_PASSWORD_CHANGE && !pathname.startsWith("/login")) {
        consumeLoginReason();
        router.replace(`/login?reason=${LOGIN_REASON_PASSWORD_CHANGE}`);
      }
      return;
    }
    if (user.mustChangePassword && pathname !== "/account/password") {
      router.replace("/account/password");
      return;
    }
    if (user.role === "admin" && !user.mustChangePassword) {
      const allowed = ADMIN_ALLOWED.some((p) => pathname === p || pathname.startsWith(`${p}/`));
      if (!allowed) router.replace("/admin");
    }
  }, [ready, user, pathname, router]);

  useEffect(() => {
    const onRequired = () => {
      if (getAccessToken()) {
        router.replace("/account/password");
      } else {
        router.replace(`/login?reason=${LOGIN_REASON_PASSWORD_CHANGE}`);
      }
    };
    window.addEventListener(PASSWORD_CHANGE_EVENT, onRequired);
    const onExpired = () => {
      const path = window.location.pathname;
      if (path === "/login" || path.startsWith("/login?")) return;
      router.replace("/login");
    };
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    return () => {
      window.removeEventListener(PASSWORD_CHANGE_EVENT, onRequired);
      window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
    };
  }, [router]);

  return <>{children}</>;
}
