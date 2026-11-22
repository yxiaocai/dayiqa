"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { changePassword } from "@/lib/api";
import { RoleGuard } from "@/components/RoleGuard";
import { useAuth } from "@/context/AuthContext";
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
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [oldError, setOldError] = useState<string | null>(null);
  const [newError, setNewError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  return (
    <div className="mx-auto w-full max-w-md min-w-0 px-4 py-10">
      <h1 className="text-2xl font-semibold text-slate-900">修改密码</h1>
      {user?.mustChangePassword && (
        <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          请勿刷新，否则需重新登录。当前为临时密码或首次登录，必须先改密后才能使用其他功能。
        </p>
      )}
      <form
        className="mt-6 space-y-3"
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
        <div>
          <input
            required
            type="password"
            placeholder="当前密码（或临时密码）"
            value={oldPassword}
            onChange={(e) => setOldPassword(e.target.value)}
            className="h-11 w-full rounded-lg border border-slate-300 px-3 text-sm"
            aria-invalid={!!oldError}
          />
          {oldError && <p className="mt-1 text-sm text-rose-600">{oldError}</p>}
        </div>
        <div>
          <input
            required
            type="password"
            placeholder="新密码（8–64 位，含字母和数字）"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="h-11 w-full rounded-lg border border-slate-300 px-3 text-sm"
            aria-invalid={!!newError}
          />
          {newError && <p className="mt-1 text-sm text-rose-600">{newError}</p>}
        </div>
        <input
          required
          type="password"
          placeholder="再次输入新密码"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          className="h-11 w-full rounded-lg border border-slate-300 px-3 text-sm"
        />
        {error && <p className="text-sm text-rose-600">{error}</p>}
        <button type="submit" disabled={pending} className="h-11 w-full rounded-lg bg-indigo-600 text-sm font-medium text-white disabled:opacity-50">
          {pending ? "提交中…" : "确认修改"}
        </button>
      </form>
    </div>
  );
}
