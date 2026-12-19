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
    <div className="mx-auto w-full max-w-lg min-w-0 px-4 py-10">
      <div className="text-center">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-600/20">
          <BookOpenIcon size={24} />
        </span>
        <h1 className="mt-4 text-2xl font-bold tracking-tight text-slate-900">欢迎使用师生答疑</h1>
        <p className="mt-1.5 text-sm text-slate-500">
          {USE_MOCK
            ? "当前为 mock 环境：可直接点选下方演示账号切换角色。老师与管理员账号由后台开通，不可自助注册。"
            : "老师与管理员账号由后台开通，不可自助注册。学生可用邮箱登录或注册。"}
        </p>
      </div>

      {tempHint && (
        <div className="mt-5 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900">
          <AlertTriangleIcon size={16} className="shrink-0 text-amber-600" />
          <span>请用临时密码重新登录后完成改密</span>
        </div>
      )}

      {user && (
        <div className="mt-5 flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/90 px-4 py-2.5 text-sm text-emerald-900">
          <span>
            当前已登录：<strong>{user.displayName}</strong>（{ROLE_LABEL[user.role]}）
          </span>
          <button
            type="button"
            className="inline-flex h-9 items-center rounded-lg px-2.5 text-xs font-medium text-emerald-800 underline hover:bg-emerald-100/70"
            onClick={() => void logout()}
          >
            退出
          </button>
        </div>
      )}

      <div className="qa-card mt-6 p-6">
        <div className="mb-5 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
          {(["login", "register"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => {
                setMode(m);
                setError(null);
              }}
              className={cn(
                "inline-flex h-10 items-center justify-center rounded-lg px-3 text-sm font-medium transition-all",
                mode === m
                  ? "bg-white text-indigo-700 shadow-xs"
                  : "text-slate-600 hover:text-slate-900",
              )}
            >
              {m === "login" ? "邮箱登录" : "学生注册"}
            </button>
          ))}
        </div>

        <form
          className="space-y-4"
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
            <label className="block text-xs font-medium text-slate-600">
              显示名
              <input
                required
                placeholder="例如：张三"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="mt-1.5 h-11 w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
              />
            </label>
          )}
          <label className="block text-xs font-medium text-slate-600">
            邮箱
            <input
              required
              type="email"
              placeholder="name@school.edu.cn"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1.5 h-11 w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
            />
          </label>
          <label className="block text-xs font-medium text-slate-600">
            密码
            <input
              required
              type="password"
              placeholder={mode === "register" ? "至少 8 位，含字母和数字" : "输入密码"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1.5 h-11 w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
            />
          </label>

          {error && (
            <p className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={pending}
            className="h-11 w-full rounded-xl bg-indigo-600 text-sm font-medium text-white shadow-sm shadow-indigo-600/20 transition-colors hover:bg-indigo-700 disabled:opacity-50"
          >
            {pending ? "请稍候…" : mode === "login" ? "登录" : "注册并进入"}
          </button>

          <p className="text-center text-xs text-slate-500">忘记密码请联系管理员重置</p>
          {USE_MOCK && (
            <p className="break-words rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-500">
              演示密码：学生 student123，老师 teacher123，管理员 admin1234。赵老师（首次改密）zhao@example.com / Temp1234。
            </p>
          )}
        </form>
      </div>

      {USE_MOCK && accounts.length > 0 && (
        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          {accounts.map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={async () => {
                setError(null);
                const session = await loginAs(a.id);
                afterLogin(session.user.mustChangePassword, session.user.role);
              }}
              className="qa-card qa-card-hover flex min-h-11 items-center gap-3 p-3.5 text-left"
            >
              <Avatar name={a.displayName} size="md" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <p className="truncate font-semibold text-slate-900">{a.displayName}</p>
                  <RoleChip role={a.role} />
                </div>
                <p className="mt-0.5 truncate text-xs text-slate-500">{a.email}</p>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function RoleChip({ role }: { role: GlobalRole }) {
  const map: Record<GlobalRole, string> = {
    student: "bg-slate-100 text-slate-700",
    teacher: "bg-indigo-50 text-indigo-700",
    admin: "bg-amber-50 text-amber-800",
  };
  return (
    <span className={cn("inline-block shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium", map[role])}>
      {ROLE_LABEL[role]}
    </span>
  );
}
