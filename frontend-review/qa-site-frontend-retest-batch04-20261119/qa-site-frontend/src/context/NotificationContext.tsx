"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { getUnreadCount } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";

interface NotificationContextValue {
  unreadCount: number;
  setUnreadCount: (next: number | ((prev: number) => number)) => void;
  refreshUnread: () => Promise<void>;
  /** 用于通知列表页/铃铛之间跨组件同步列表状态（版本号递增触发刷新） */
  version: number;
  bumpVersion: () => void;
}

const NotificationContext = createContext<NotificationContextValue | null>(null);

export function NotificationProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [unreadCount, setUnreadCountState] = useState(0);
  const [version, setVersion] = useState(0);

  const setUnreadCount = useCallback((next: number | ((prev: number) => number)) => {
    setUnreadCountState((prev) => {
      const value = typeof next === "function" ? next(prev) : next;
      return Math.max(0, value);
    });
  }, []);

  const refreshUnread = useCallback(async () => {
    if (!user) {
      setUnreadCountState(0);
      return;
    }
    try {
      const res = await getUnreadCount();
      setUnreadCountState(Math.max(0, res.data.unreadCount));
    } catch {
      // 网络波动时保持原值
    }
  }, [user]);

  const bumpVersion = useCallback(() => {
    setVersion((v) => v + 1);
  }, []);

  useEffect(() => {
    if (!user) return;
    let alive = true;
    const load = () => {
      void getUnreadCount()
        .then((res) => {
          if (alive) setUnreadCountState(Math.max(0, res.data.unreadCount));
        })
        .catch(() => {});
    };
    load();
    const timer = window.setInterval(load, 45_000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [user]);

  const effectiveUnread = user ? unreadCount : 0;

  return (
    <NotificationContext.Provider
      value={{
        unreadCount: effectiveUnread,
        setUnreadCount,
        refreshUnread,
        version,
        bumpVersion,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  const ctx = useContext(NotificationContext);
  if (!ctx) throw new Error("useNotifications must be used within NotificationProvider");
  return ctx;
}
