"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { joinCourse } from "@/lib/api";
import { RoleGuard } from "@/components/RoleGuard";
import { KeyIcon } from "@/components/Icons";
import { useToast } from "@/context/ToastContext";
import { errorMessage } from "@/lib/utils";
import { INVITE_CODE_HINT, isValidInviteCodeFormat, normalizeInviteCode } from "@/lib/invite";

export function JoinPage() {
  return (
    <RoleGuard roles={["student"]} hint="只有学生可以通过邀请码加入课程。">
      <JoinForm />
    </RoleGuard>
  );
}

function JoinForm() {
  const router = useRouter();
  const toast = useToast();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  return (
    <div className="mx-auto w-full max-w-md min-w-0 px-4 py-10">
      <div className="qa-card p-6 sm:p-7">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
          <KeyIcon size={22} />
        </span>
        <h1 className="mt-4 text-2xl font-bold tracking-tight text-slate-900">加入课程</h1>
        <p className="mt-1.5 text-sm leading-relaxed text-slate-500">
          {INVITE_CODE_HINT}。展示为大写，输入大小写均可。
        </p>

        <form
          className="mt-6 space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const normalized = normalizeInviteCode(code);
            setCode(normalized);
            setError(null);
            if (!isValidInviteCodeFormat(normalized)) {
              setError(INVITE_CODE_HINT);
              return;
            }
            setPending(true);
            try {
              const res = await joinCourse(normalized);
              toast.success(`已加入「${res.data.name}」`);
              router.push(`/?courseId=${res.data.id}`);
            } catch (err) {
              setError(errorMessage(err));
            } finally {
              setPending(false);
            }
          }}
        >
          <label className="block text-xs font-medium text-slate-600">
            课程邀请码
            <input
              value={code}
              onChange={(e) => setCode(normalizeInviteCode(e.target.value))}
              placeholder="例如：7K2Q9MAB3X"
              autoCapitalize="characters"
              className="mt-1.5 h-12 w-full rounded-xl border border-slate-200 bg-slate-50/50 px-4 font-mono text-base tracking-widest uppercase text-slate-900 outline-none transition-colors focus:border-indigo-400 focus:bg-white focus:ring-2 focus:ring-indigo-100"
            />
          </label>
          {error && (
            <p className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 break-words">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={pending || !code.trim()}
            className="h-11 w-full rounded-xl bg-indigo-600 text-sm font-medium text-white shadow-sm shadow-indigo-600/20 transition-colors hover:bg-indigo-700 disabled:opacity-50"
          >
            {pending ? "加入中…" : "加入课程"}
          </button>
        </form>
      </div>
    </div>
  );
}
