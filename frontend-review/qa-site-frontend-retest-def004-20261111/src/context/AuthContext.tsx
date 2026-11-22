"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { AuthSession, GlobalRole, User } from "@/lib/types";
import { getCurrentUser, subscribeSession } from "@/lib/session";
import {
  login as apiLogin,
  loginAs as apiLoginAs,
  logout as apiLogout,
  register as apiRegister,
  restoreSession,
} from "@/lib/api";

interface AuthContextValue {
  user: User | null;
  ready: boolean;
  login: (email: string, password: string) => Promise<AuthSession>;
  loginAs: (userId: string) => Promise<AuthSession>;
  register: (email: string, password: string, displayName: string) => Promise<AuthSession>;
  logout: () => Promise<void>;
  hasRole: (...roles: GlobalRole[]) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const unsub = subscribeSession(() => setUser(getCurrentUser()));
    let cancelled = false;
    void restoreSession().finally(() => {
      if (cancelled) return;
      setUser(getCurrentUser());
      setReady(true);
    });
    return () => {
      cancelled = true;
      unsub();
    };
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      ready,
      login: async (email, password) => {
        const res = await apiLogin(email, password);
        return res.data;
      },
      loginAs: async (userId) => {
        const res = await apiLoginAs(userId);
        return res.data;
      },
      register: async (email, password, displayName) => {
        const res = await apiRegister(email, password, displayName);
        return res.data;
      },
      logout: async () => {
        await apiLogout();
      },
      hasRole: (...roles) => !!user && roles.includes(user.role),
    }),
    [user, ready],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth 必须在 AuthProvider 内使用");
  return ctx;
}
