"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { listDemoAccounts, USE_MOCK } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { BookOpenIcon, AlertTriangleIcon } from "@/components/Icons";
import { Avatar } from "@/components/Avatar";
import { ROLE_LABEL, cn, errorMessage, rateLimitMessage } from "@/lib/utils";
import { LOGIN_REASON_PASSWORD_CHANGE, consumeLoginReason, peekLoginReason } from "@/lib/auth-hint";
import type { GlobalRole } from "@/lib/types";

const noopSubscribe = () => () => {};

export function LoginPage() {
  const { user, login, loginAs, register, logout } = useAuth();
  const router = useRouter();
  const search = useSearchParams();
  const accounts = useMemo(() => (USE_MOCK ? listDemoAccounts() : []), []);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [mode, setMode] = useState<"login" | "register">("login");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const storedReason = useSyncExternalStore(noopSubscribe, peekLoginReason, () => null);
  useEffect(() => () => void consumeLoginReason(), []);
  const tempHint = (search.get("reason") || storedReason) === LOGIN_REASON_PASSWORD_CHANGE;

  const afterLogin = (mustChange?: boolean, role?: GlobalRole) => {
    if (mustChange) router.replace("/account/password");
    else if (role === "admin") router.replace("/admin");
    else router.replace("/");
  };

  return (
    <div className="mx-auto w-full max-w-[25rem] min-w-0 px-4 pb-6 pt-8 sm:pt-14">
      <div>
        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white">
          <BookOpenIcon size={18} />
        </span>
        <h1 className="mt-5 text-[1.5rem] font-semibold tracking-tight text-slate-900">
          {mode === "login" ? "登录师生答疑" : "注册学生账号"}
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed text-slate-500">
          老师与管理员账号由后台开通，不可自助注册。
        </p>
      </div>

      {tempHint && (
        <div role="alert" className="ui-notice ui-notice-warning mt-5">
          <AlertTriangleIcon size={15} className="mt-0.5 shrink-0 text-amber-600" />
          <span>请用临时密码重新登录后完成改密</span>
        </div>
      )}

      {user && (
        <div className="ui-notice mt-5 items-center justify-between">
          <span className="min-w-0">
            当前已登录：<strong className="font-semibold text-slate-900">{user.displayName}</strong>（{ROLE_LABEL[user.role]}）
          </span>
          <button type="button" className="ui-btn ui-btn-ghost ui-btn-sm -my-1" onClick={() => void logout()}>
            退出
          </button>
        </div>
      )}

      <div className="mt-6">
        <div className="ui-tabs" role="tablist" aria-label="登录方式">
          {(["login", "register"] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              onClick={() => {
                setMode(m);
                setError(null);
              }}
              className="ui-tab"
            >
              {m === "login" ? "邮箱登录" : "学生注册"}
            </button>
          ))}
        </div>

        <form
          className="mt-5 space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            setPending(true);
            setError(null);
            try {
              const session =
                mode === "login"
                  ? await login(email, password)
                  : await register(email, password, displayName);
              afterLogin(session.user.mustChangePassword, session.user.role);
            } catch (err) {
              const limited = rateLimitMessage(err);
              if (limited) {
                setError(
                  mode === "register"
                    ? limited.startsWith("注册")
                      ? limited
                      : "注册尝试过于频繁，请稍后再试"
                    : limited,
                );
              } else {
                setError(errorMessage(err));
              }
            } finally {
              setPending(false);
            }
          }}
        >
          {mode === "register" && (
            <label className="block text-[13px] font-medium text-slate-700">
              显示名
              <input
                required
                autoComplete="nickname"
                placeholder="例如：张三"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="ui-input mt-1.5"
              />
            </label>
          )}
          <label className="block text-[13px] font-medium text-slate-700">
            邮箱
            <input
              required
              type="email"
              autoComplete="email"
              placeholder="name@school.edu.cn"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="ui-input mt-1.5"
            />
          </label>
          <label className="block text-[13px] font-medium text-slate-700">
            密码
            <input
              required
              type="password"
              autoComplete={mode === "register" ? "new-password" : "current-password"}
              placeholder={mode === "register" ? "至少 8 位，含字母和数字" : "输入密码"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="ui-input mt-1.5"
            />
          </label>

          {error && (
            <p role="alert" className="ui-notice ui-notice-danger">
              {error}
            </p>
          )}

          <button type="submit" disabled={pending} className="ui-btn ui-btn-primary h-10 w-full">
            {pending ? "请稍候…" : mode === "login" ? "登录" : "注册并进入"}
          </button>

          <p className="text-center text-xs text-slate-500">忘记密码请联系管理员重置</p>
        </form>
      </div>

      {USE_MOCK && accounts.length > 0 && (
        <section className="mt-9" aria-labelledby="demo-accounts-title">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="demo-accounts-title" className="text-[13px] font-semibold text-slate-700">
              演示账号
            </h2>
            <span className="text-xs text-slate-400">Mock 环境，点击直接进入</span>
          </div>
          <div className="qa-list mt-2.5">
            {accounts.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={async () => {
                  setError(null);
                  const session = await loginAs(a.id);
                  afterLogin(session.user.mustChangePassword, session.user.role);
                }}
                className="qa-card qa-card-hover flex min-h-12 w-full items-center gap-3 px-3.5 py-2.5 text-left"
              >
                <Avatar name={a.displayName} size="md" />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="truncate text-sm font-medium text-slate-900">{a.displayName}</span>
                    <RoleChip role={a.role} />
                  </span>
                  <span className="block truncate text-xs text-slate-500">{a.email}</span>
                </span>
              </button>
            ))}
          </div>
          <p className="mt-2.5 break-words text-xs leading-relaxed text-slate-400">
            演示密码：学生 student123，老师 teacher123，管理员 admin1234。赵老师（首次改密）zhao@example.com / Temp1234。
          </p>
        </section>
      )}
    </div>
  );
}

function RoleChip({ role }: { role: GlobalRole }) {
  const map: Record<GlobalRole, string> = {
    student: "text-slate-500",
    teacher: "text-indigo-700",
    admin: "text-amber-700",
  };
  return (
    <span className={cn("inline-block shrink-0 text-xs", map[role])}>
      {ROLE_LABEL[role]}
    </span>
  );
}
