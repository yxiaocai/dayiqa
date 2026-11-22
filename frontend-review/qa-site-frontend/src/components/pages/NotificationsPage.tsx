"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { Notification } from "@/lib/types";
import { listNotifications, markAllNotificationsRead, markNotificationRead } from "@/lib/api";
import { RoleGuard } from "@/components/RoleGuard";
import { NOTIFICATION_LABEL, formatRelativeTime } from "@/lib/utils";

export function NotificationsPage() {
  return (
    <RoleGuard roles={["student", "teacher", "admin"]} hint="登录后查看通知。">
      <List />
    </RoleGuard>
  );
}

function List() {
  const [items, setItems] = useState<Notification[]>([]);
  useEffect(() => {
    void listNotifications().then((r) => setItems(r.data));
  }, []);
  return (
    <div className="mx-auto w-full max-w-2xl min-w-0 px-4 py-6">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">通知</h1>
        <button type="button" className="inline-flex h-11 items-center text-sm text-indigo-600" onClick={() => void markAllNotificationsRead().then(() => listNotifications().then((r) => setItems(r.data)))}>
          全部已读
        </button>
      </div>
      <ul className="mt-4 space-y-2">
        {items.length === 0 && <li className="text-sm text-slate-500">暂无通知。</li>}
        {items.map((n) => {
          const href = n.clickable !== false && n.payload.questionId ? `/q/${n.payload.questionId}` : undefined;
          const body = (
            <div className={`rounded-xl border bg-white p-3 ${n.readAt ? "opacity-70" : ""}`}>
              <p className="text-sm font-medium">{NOTIFICATION_LABEL[n.type] ?? n.type}</p>
              <p className="mt-1 break-words text-sm text-slate-600">{n.payload.questionTitle ?? n.payload.message ?? n.payload.excerpt}</p>
              <p className="mt-1 text-xs text-slate-400">{formatRelativeTime(n.createdAt)}</p>
            </div>
          );
          return (
            <li key={n.id}>
              {href ? (
                <Link href={href} onClick={() => { if (!n.readAt) void markNotificationRead(n.id); }}>{body}</Link>
              ) : (
                body
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
