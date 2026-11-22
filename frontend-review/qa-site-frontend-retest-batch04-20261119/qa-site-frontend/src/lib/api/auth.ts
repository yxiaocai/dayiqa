import type { ApiSuccess, AuthSession, User } from "@/lib/types";
import {
  AUTH_BASE,
  USE_MOCK,
  ApiRequestError,
  apiFetch,
  authCookieFetch,
  handlePasswordChangeRequired,
  isPasswordChangeRequired,
  registerRefreshHandler,
  requireUser,
  sharedRefresh,
} from "@/lib/api/client";
import { mockAuth, mockPassword } from "@/mocks/handlers";
import { clearAllMockAuthStorage, clearMockRefreshCookie } from "@/mocks/refresh-cookie";
import { revokeMockAccess } from "@/mocks/tokens";
import { clearMemorySession, getAccessToken, getCurrentUser, setAccessToken, setSession } from "@/lib/session";
import { clearUserDrafts } from "@/lib/drafts";
import { peekLoginReason, LOGIN_REASON_PASSWORD_CHANGE } from "@/lib/auth-hint";
import { delay, supersededRetryDelay } from "@/lib/refresh-lock";

function remember(session: AuthSession) {
  setSession({ accessToken: session.accessToken, user: session.user });
}

export async function login(email: string, password: string): Promise<ApiSuccess<AuthSession>> {
  const res = USE_MOCK
    ? mockAuth.login(email, password)
    : await apiFetch<AuthSession>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
        skipAuthRetry: true,
      });
  remember(res.data);
  return res;
}

/** 开发期：登录页一键切换角色，仅 mock。真实模式必须拒绝且不改当前会话。 */
export async function loginAs(userId: string): Promise<ApiSuccess<AuthSession>> {
  if (!USE_MOCK) {
    throw new ApiRequestError(403, { code: "FORBIDDEN", message: "真实模式不支持演示账号登录" });
  }
  const res = mockAuth.loginAs(userId);
  remember(res.data);
  return res;
}

export async function register(email: string, password: string, displayName: string) {
  const res = USE_MOCK
    ? mockAuth.register(email, password, displayName)
    : await apiFetch<AuthSession>("/auth/register", {
        method: "POST",
        body: JSON.stringify({ email, password, displayName }),
        skipAuthRetry: true,
      });
  remember(res.data);
  return res;
}

export async function changePassword(oldPassword: string, newPassword: string) {
  // 改密失败可能是 400 VALIDATION_ERROR / 429 RATE_LIMITED，绝不能当作 401 去 refresh 或清会话
  const res = USE_MOCK
    ? mockPassword.change(requireUser({ allowMustChange: true }), oldPassword, newPassword)
    : await apiFetch<AuthSession>("/auth/change-password", {
        method: "POST",
        body: JSON.stringify({ oldPassword, newPassword }),
        skipAuthRetry: true,
      });
  remember(res.data);
  return res;
}

export async function logout() {
  const uid = getCurrentUser()?.id;
  const access = getAccessToken();
  try {
    if (USE_MOCK) {
      mockAuth.logout();
    } else {
      await authCookieFetch("/logout", { method: "POST", body: JSON.stringify({}) });
    }
  } catch {
    // 无论成功、401 还是网络错误，都清本地登录态与该用户草稿
  } finally {
    if (uid) clearUserDrafts(uid);
    if (USE_MOCK) {
      revokeMockAccess(access);
      clearMockRefreshCookie();
    }
    clearMemorySession();
  }
}

function isRefreshSuperseded(err: unknown): boolean {
  return !!(err && typeof err === "object" && "code" in err && (err as { code: string }).code === "REFRESH_SUPERSEDED");
}

function isUnauthorizedRefresh(err: unknown): boolean {
  const status = err && typeof err === "object" && "status" in err ? Number((err as { status: number }).status) : 0;
  const code = err && typeof err === "object" && "code" in err ? String((err as { code: string }).code) : "";
  return status === 401 || code === "INVALID_REFRESH_TOKEN" || code === "UNAUTHORIZED";
}

/** 实际发起一次 /auth/refresh。409 REFRESH_SUPERSEDED 原样抛出，不得清会话。 */
async function doRefresh(): Promise<AuthSession> {
  if (USE_MOCK) {
    return mockAuth.refresh().data;
  }
  // 约定 login/refresh 响应体带 user（与 GET /users/me 同结构）；仅在缺失时回退拉一次资料
  const res = await authCookieFetch<{ accessToken: string; expiresIn: number; user?: User }>(
    "/refresh",
    { method: "POST" },
  );
  let user = res.data.user;
  if (!user) {
    setAccessToken(res.data.accessToken);
    const me = await apiFetch<User>("/users/me", { skipAuthRetry: true });
    user = me.data;
  }
  return { user, accessToken: res.data.accessToken, expiresIn: res.data.expiresIn };
}

async function tryRefreshOnce(): Promise<boolean> {
  const session = await doRefresh();
  remember(session);
  return true;
}

export async function tryRefresh(): Promise<boolean> {
  try {
    return await tryRefreshOnce();
  } catch (err) {
    if (isPasswordChangeRequired(err)) {
      handlePasswordChangeRequired("refresh");
      return false;
    }
    if (isRefreshSuperseded(err)) {
      await delay(supersededRetryDelay());
      try {
        return await tryRefreshOnce();
      } catch (retryErr) {
        if (isPasswordChangeRequired(retryErr)) {
          handlePasswordChangeRequired("refresh");
          return false;
        }
        if (isUnauthorizedRefresh(retryErr) && USE_MOCK) clearMockRefreshCookie();
        return false;
      }
    }
    if (USE_MOCK) clearMockRefreshCookie();
    return false;
  }
}

/** 启动恢复会话。走 sharedRefresh，与 401 重试合并为同一标签内一次刷新。 */
export async function restoreSession(): Promise<"ok" | "password-change" | "none"> {
  // 真实模式不得读取残留的 mock sessionStorage / localStorage 来恢复登录态
  if (!USE_MOCK) {
    clearAllMockAuthStorage();
  }
  const ok = await sharedRefresh();
  if (ok) return "ok";
  if (peekLoginReason() === LOGIN_REASON_PASSWORD_CHANGE) return "password-change";
  return "none";
}

export function listDemoAccounts() {
  if (!USE_MOCK) return [];
  return mockAuth.demoAccounts();
}

registerRefreshHandler(tryRefresh);

export const authEndpoints = {
  refresh: `${AUTH_BASE}/refresh`,
  logout: `${AUTH_BASE}/logout`,
};
