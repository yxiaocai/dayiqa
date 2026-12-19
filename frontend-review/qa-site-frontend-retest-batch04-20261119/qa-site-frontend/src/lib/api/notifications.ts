import type { Notification } from "@/lib/types";
import { USE_MOCK, apiFetch, requireUser, withAuthRetry } from "@/lib/api/client";
import { mockNotifications } from "@/mocks/handlers";

export async function listNotifications(unreadOnly = false) {
  if (USE_MOCK) return withAuthRetry(() => mockNotifications.list(requireUser(), unreadOnly));
  const q = unreadOnly ? "?unread=true" : "";
  return apiFetch<Notification[]>(`/notifications${q}`);
}

export async function getUnreadCount() {
  if (USE_MOCK) return withAuthRetry(() => mockNotifications.unreadCount(requireUser()));
  return apiFetch<{ unreadCount: number }>("/notifications/unread-count");
}

export async function markNotificationRead(id: string) {
  if (USE_MOCK) return withAuthRetry(() => mockNotifications.markRead(requireUser(), id));
  return apiFetch<Notification>(`/notifications/${id}/read`, { method: "POST" });
}

export async function markAllNotificationsRead() {
  if (USE_MOCK) return withAuthRetry(() => mockNotifications.markAll(requireUser()));
  return apiFetch<{ updated: number }>("/notifications/read-all", { method: "POST" });
}

export async function deleteNotification(id: string) {
  if (USE_MOCK) return withAuthRetry(() => mockNotifications.remove(requireUser(), id));
  return apiFetch<null>(`/notifications/${id}`, { method: "DELETE" });
}
