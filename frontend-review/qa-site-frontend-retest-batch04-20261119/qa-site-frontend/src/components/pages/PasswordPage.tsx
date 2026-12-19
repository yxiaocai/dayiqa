"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { changePassword } from "@/lib/api";
import { RoleGuard } from "@/components/RoleGuard";
import { AlertTriangleIcon, LockIcon } from "@/components/Icons";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { errorMessage, fieldErrors, rateLimitMessage } from "@/lib/utils";

export function PasswordPage() {
  return (
    <RoleGuard roles={["student", "teacher", "admin"]} hint="请先登录后再修改密码。">
      <PasswordForm />
    </RoleGuard>
  );
}

function PasswordForm() {
  const { user } = useAuth();
  const router = useRouter();
  const toast = useToast();
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [oldError, setOldError] = useState<string | null>(null);
  const [newError, setNewError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  return (
    <div className="mx-auto w-full max-w-md min-w-0 px-4 py-10">
      <div className="qa-card p-6 sm:p-7">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
          <LockIcon size={22} />
        </span>
        <h1 className="mt-4 text-2xl font-bold tracking-tight text-slate-900">修改密码</h1>
        <p className="mt-1 text-sm text-slate-500">新密码须为 8–64 位，包含字母和数字。</p>

        {user?.mustChangePassword && (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-200/90 bg-amber-50/90 px-3.5 py-2.5 text-sm text-amber-900">
            <AlertTriangleIcon size={16} className="mt-0.5 shrink-0 text-amber-600" />
            <span>请勿刷新，否则需重新登录。当前为临时密码或首次登录，必须先改密后才能使用其他功能。</span>
          </div>
        )}

        <form
          className="mt-6 space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            setError(null);
            setOldError(null);
            setNewError(null);
            if (newPassword !== confirm) {
              setNewError("两次输入的新密码不一致");
              return;
            }
            setPending(true);
            try {
              const res = await changePassword(oldPassword, newPassword);
              toast.success("密码修改成功");
              if (res.data.user.role === "admin") router.replace("/admin");
              else router.replace("/");
            } catch (err) {
              const fields = fieldErrors(err);
              if (fields.oldPassword) setOldError(fields.oldPassword);
              if (fields.newPassword) setNewError(fields.newPassword);
              const limited = rateLimitMessage(err);
              if (limited) setError(limited);
              else if (!fields.oldPassword && !fields.newPassword) setError(errorMessage(err));
            } finally {
              setPending(false);
            }
          }}
        >
          <label className="block text-xs font-medium text-slate-600">
            当前密码（或临时密码）
            <input
              required
              type="password"
              placeholder="输入当前密码"
              value={oldPassword}
              onChange={(e) => setOldPassword(e.target.value)}
              className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
              aria-invalid={!!oldError}
            />
            {oldError && <p className="mt-1 text-xs text-rose-600">{oldError}</p>}
          </label>

          <label className="block text-xs font-medium text-slate-600">
            新密码
            <input
              required
              type="password"
              placeholder="8–64 位，含字母和数字"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
              aria-invalid={!!newError}
            />
            {newError && <p className="mt-1 text-xs text-rose-600">{newError}</p>}
          </label>

          <label className="block text-xs font-medium text-slate-600">
            确认新密码
            <input
              required
              type="password"
              placeholder="再次输入新密码"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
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
            {pending ? "提交中…" : "确认修改"}
          </button>
        </form>
      </div>
    </div>
  );
}
