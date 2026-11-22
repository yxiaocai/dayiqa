"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { joinCourse } from "@/lib/api";
import { RoleGuard } from "@/components/RoleGuard";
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
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  return (
    <div className="mx-auto w-full max-w-md min-w-0 px-4 py-10">
      <h1 className="text-2xl font-semibold text-slate-900">加入课程</h1>
      <p className="mt-1 text-sm text-slate-500">{INVITE_CODE_HINT}。展示为大写，输入大小写均可。</p>
      <form
        className="mt-6 space-y-3"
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
            router.push(`/?courseId=${res.data.id}`);
          } catch (err) {
            setError(errorMessage(err));
          } finally {
            setPending(false);
          }
        }}
      >
        <input
          value={code}
          onChange={(e) => setCode(normalizeInviteCode(e.target.value))}
          placeholder="输入邀请码"
          autoCapitalize="characters"
          className="h-11 w-full rounded-lg border px-3 font-mono text-sm tracking-wide uppercase"
        />
        {error && <p className="break-words text-sm text-rose-600">{error}</p>}
        <button type="submit" disabled={pending} className="h-11 w-full rounded-lg bg-indigo-600 text-sm font-medium text-white disabled:opacity-50">
          {pending ? "加入中…" : "加入"}
        </button>
      </form>
    </div>
  );
}
