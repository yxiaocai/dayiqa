"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { listDemoAccounts, USE_MOCK } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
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
  // 登录原因来自 URL（?reason=）或被强制登出时留在内存里的一次性提示：用 useSyncExternalStore 读取（服务端快照为 null），
  // 离开登录页时再清除，不在 effect 里同步 setState。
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
      <h1 className="text-2xl font-semibold text-slate-900">登录</h1>
      <p className="mt-1 text-sm text-slate-500">
        {USE_MOCK
          ? "当前为 mock 环境：可直接点选下方演示账号切换角色。老师与管理员账号由后台开通，不可自助注册。"
          : "老师与管理员账号由后台开通，不可自助注册。学生可用邮箱登录或注册。"}
      </p>

      {tempHint && (
        <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          请用临时密码重新登录后完成改密
        </p>
      )}

      {user && (
        <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          当前已登录：{user.displayName}（{ROLE_LABEL[user.role]}）。
          <button type="button" className="ml-2 min-h-11 underline" onClick={() => void logout()}>
            退出
          </button>
        </div>
      )}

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
            className="min-h-11 rounded-xl border border-slate-200 bg-white p-4 text-left hover:border-indigo-300 hover:shadow-sm"
          >
            <p className="font-medium text-slate-900">{a.displayName}</p>
            <p className="mt-0.5 break-all text-xs text-slate-500">{a.email}</p>
            <RoleChip role={a.role} />
          </button>
        ))}
      </div>
      )}

      <div className="mt-8 rounded-xl border border-slate-200 bg-white p-5">
        <div className="mb-4 flex gap-2">
          {(["login", "register"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => {
                setMode(m);
                setError(null);
              }}
              className={cn(
                "inline-flex h-11 items-center rounded-md px-3 text-sm",
                mode === m ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-600",
              )}
            >
              {m === "login" ? "邮箱登录" : "注册（仅学生）"}
            </button>
          ))}
        </div>
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            setPending(true);
            setError(null);
            try {
              const session =
                mode === "login" ? await login(email, password) : await register(email, password, displayName);
              afterLogin(session.user.mustChangePassword, session.user.role);
            } catch (err) {
              const limited = rateLimitMessage(err);
              if (limited) {
                setError(mode === "register" ? (limited.startsWith("注册") ? limited : "注册尝试过于频繁，请稍后再试") : limited);
              } else {
                setError(errorMessage(err));
              }
            } finally {
              setPending(false);
            }
          }}
        >
          {mode === "register" && (
            <input
              required
              placeholder="显示名"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="h-11 w-full min-w-0 rounded-lg border border-slate-300 px-3 text-sm"
            />
          )}
          <input
            required
            type="email"
            placeholder="邮箱"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="h-11 w-full min-w-0 rounded-lg border border-slate-300 px-3 text-sm"
          />
          <input
            required
            type="password"
            placeholder={mode === "register" ? "至少 8 位，含字母和数字" : "密码"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="h-11 w-full min-w-0 rounded-lg border border-slate-300 px-3 text-sm"
          />
          {error && <p className="text-sm text-rose-600">{error}</p>}
          <button
            type="submit"
            disabled={pending}
            className="h-11 w-full rounded-lg bg-indigo-600 text-sm font-medium text-white disabled:opacity-50"
          >
            {pending ? "请稍候…" : mode === "login" ? "登录" : "注册并进入"}
          </button>
          <p className="text-sm text-slate-600">忘记密码请联系管理员重置</p>
          {USE_MOCK && (
          <p className="break-words text-xs text-slate-400">
            演示密码：学生 student123，老师 teacher123，管理员 admin1234。赵老师（首次改密）zhao@example.com / Temp1234。
          </p>
          )}
        </form>
      </div>
    </div>
  );
}

function RoleChip({ role }: { role: GlobalRole }) {
  const map: Record<GlobalRole, string> = {
    student: "bg-slate-100 text-slate-700",
    teacher: "bg-indigo-50 text-indigo-700",
    admin: "bg-amber-50 text-amber-800",
  };
  return <span className={cn("mt-2 inline-block rounded-full px-2 py-0.5 text-xs", map[role])}>{ROLE_LABEL[role]}</span>;
}
