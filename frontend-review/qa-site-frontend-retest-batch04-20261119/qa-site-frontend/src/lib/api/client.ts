/**
 * 统一请求封装。
 * NEXT_PUBLIC_USE_MOCK !== "false" 时走 src/mocks；切换真实后端只需改环境变量。
 *
 * 鉴权：
 * - access token 只放内存，请求头 Authorization: Bearer
 * - refresh token 由 HttpOnly Cookie（Path=/api/v1/auth）携带
 * - 仅 /auth/refresh 与 /auth/logout 使用 credentials: 'include' 和 X-Requested-With: fetch
 *   完整路径为 ${API_BASE}/auth/refresh 与 ${API_BASE}/auth/logout（默认 /api/v1/auth/*）
 */
import type { ApiErrorBody, ApiSuccess, User } from "@/lib/types";
import { clearMemorySession, getAccessToken, getCurrentUser } from "@/lib/session";
import { LOGIN_REASON_PASSWORD_CHANGE, setLoginReason } from "@/lib/auth-hint";
import { withRefreshLock } from "@/lib/refresh-lock";
import { isMockAccessValid } from "@/mocks/tokens";
import { USE_MOCK } from "@/lib/runtime-config";

export { USE_MOCK };

export const PASSWORD_CHANGE_EVENT = "qa-site:password-change-required";
export const SESSION_EXPIRED_EVENT = "qa-site:session-expired";

export function isPasswordChangeRequired(err: unknown): boolean {
  return !!(err && typeof err === "object" && "code" in err && (err as { code: string }).code === "PASSWORD_CHANGE_REQUIRED");
}

/**
 * 统一拦截 403 PASSWORD_CHANGE_REQUIRED：
 * - 内存中仍有 access token（业务接口拒绝）→ 跳 /account/password，不触发 refresh
 * - 无会话（含启动或 refresh 本身 403）→ 清空会话，记下登录提示，跳 /login
 * 绝不会把该错误交给 401 刷新重试。
 */
export function handlePasswordChangeRequired(source: "api" | "refresh" = "api") {
  const hasAccess = !!getAccessToken();
  if (source === "refresh" || !hasAccess) {
    setLoginReason(LOGIN_REASON_PASSWORD_CHANGE);
    clearMemorySession();
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent(PASSWORD_CHANGE_EVENT, { detail: "login" }));
    }
    return;
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(PASSWORD_CHANGE_EVENT, { detail: "password" }));
  }
}

/** @deprecated 使用 handlePasswordChangeRequired */
export function notifyPasswordChangeRequired() {
  handlePasswordChangeRequired("api");
}


export const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL ?? "/api/v1";
/** 认证接口与业务接口同属 API_BASE，即 /api/v1/auth/* */
export const AUTH_BASE = `${API_BASE.replace(/\/$/, "")}/auth`;

export class ApiRequestError extends Error {
  status: number;
  code: string;
  details: { field: string; message: string }[] | null;
  retryAfter: number | null;

  constructor(
    status: number,
    body: ApiErrorBody["error"] | { code: string; message: string; details?: null },
    retryAfter: number | null = null,
  ) {
    super(body.message);
    this.status = status;
    this.code = body.code;
    this.details = body.details ?? null;
    this.retryAfter = retryAfter;
  }
}

export function parseRetryAfter(header: string | null): number | null {
  if (!header) return null;
  const asNumber = Number(header);
  if (Number.isFinite(asNumber) && asNumber >= 0) return Math.floor(asNumber);
  const at = Date.parse(header);
  if (Number.isNaN(at)) return null;
  return Math.max(0, Math.ceil((at - Date.now()) / 1000));
}

function notifySessionExpired() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(SESSION_EXPIRED_EVENT));
}

export interface ApiFetchOptions extends RequestInit {
  /** 为 true 时遇到 401 不再刷新重试（用于 refresh 自身或已重试过的请求） */
  skipAuthRetry?: boolean;
}

type RefreshFn = () => Promise<boolean>;
let refreshFn: RefreshFn | null = null;
let refreshPromise: Promise<boolean> | null = null;

/** 由 auth 模块注入，避免循环依赖 */
export function registerRefreshHandler(fn: RefreshFn) {
  refreshFn = fn;
}

/** 同一标签内所有调用方（含启动 restoreSession、401 重试）共用同一个 Promise。 */
export function sharedRefresh(): Promise<boolean> {
  if (!refreshFn) return Promise.resolve(false);
  if (!refreshPromise) {
    const run = refreshFn;
    refreshPromise = withRefreshLock(() => run())
      .catch(() => false)
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

export async function apiFetch<T>(path: string, init: ApiFetchOptions = {}): Promise<ApiSuccess<T>> {
  const { skipAuthRetry, ...rest } = init;
  const token = getAccessToken();
  const headers = new Headers(rest.headers);
  if (!headers.has("Content-Type") && rest.body) {
    headers.set("Content-Type", "application/json");
  }
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const res = await fetch(`${API_BASE}${path}`, { ...rest, headers });
  const parsed = await parseResponse<T>(res);

  if (parsed instanceof ApiRequestError && isPasswordChangeRequired(parsed)) {
    notifyPasswordChangeRequired();
    throw parsed;
  }

  if (res.status === 401 && !skipAuthRetry) {
    try {
      const ok = await sharedRefresh();
      if (ok) {
        return apiFetch<T>(path, { ...init, skipAuthRetry: true });
      }
    } catch (err) {
      if (isPasswordChangeRequired(err)) {
        handlePasswordChangeRequired("refresh");
        throw err;
      }
    }
    clearMemorySession();
    notifySessionExpired();
    throw parsed instanceof ApiRequestError
      ? parsed
      : new ApiRequestError(401, { code: "UNAUTHORIZED", message: "请先登录", details: null });
  }

  if (parsed instanceof ApiRequestError) throw parsed;
  return parsed;
}

/**
 * 仅用于 /auth/refresh 与 /auth/logout（即 /api/v1/auth/refresh、/api/v1/auth/logout）。
 * 带 Cookie 与 X-Requested-With: fetch。
 */
export async function authCookieFetch<T>(
  path: string,
  init: RequestInit = {},
): Promise<ApiSuccess<T>> {
  const headers = new Headers(init.headers);
  if (!headers.has("Content-Type") && init.body) {
    headers.set("Content-Type", "application/json");
  }
  headers.set("X-Requested-With", "fetch");
  const res = await fetch(`${AUTH_BASE}${path}`, {
    ...init,
    credentials: "include",
    headers,
  });
  const parsed = await parseResponse<T>(res);
  if (parsed instanceof ApiRequestError) throw parsed;
  return parsed;
}

async function parseResponse<T>(res: Response): Promise<ApiSuccess<T> | ApiRequestError> {
  if (res.status === 204) {
    return { success: true, data: null as T };
  }
  let json: ApiSuccess<T> | ApiErrorBody | null = null;
  try {
    json = (await res.json()) as ApiSuccess<T> | ApiErrorBody;
  } catch {
    return new ApiRequestError(res.status, {
      code: res.ok ? "INTERNAL_ERROR" : "UNAUTHORIZED",
      message: res.ok ? "响应解析失败" : "请先登录",
      details: null,
    });
  }
  if (!json || !("success" in json) || json.success !== true) {
    const err = (json as ApiErrorBody)?.error ?? {
      code: "INTERNAL_ERROR",
      message: "请求失败",
      details: null,
    };
    return new ApiRequestError(res.status, err, parseRetryAfter(res.headers.get("Retry-After")));
  }
  return json;
}

export function currentUser(): User | null {
  return getCurrentUser();
}

export function requireUser(opts?: { allowMustChange?: boolean }): User {
  const user = getCurrentUser();
  if (!user) {
    throw new ApiRequestError(401, { code: "UNAUTHORIZED", message: "请先登录", details: null });
  }
  if (user.mustChangePassword && !opts?.allowMustChange) {
    const err = new ApiRequestError(403, {
      code: "PASSWORD_CHANGE_REQUIRED",
      message: "请先修改密码后再继续使用",
      details: null,
    });
    notifyPasswordChangeRequired();
    throw err;
  }
  return user;
}

/** mock 调用遇到 401 时刷新并重试，与真实 apiFetch 行为一致 */
function assertMockAccess() {
  if (!USE_MOCK) return;
  const token = getAccessToken();
  if (!token) return;
  if (!isMockAccessValid(token)) {
    throw new ApiRequestError(401, { code: "UNAUTHORIZED", message: "请先登录", details: null });
  }
}

async function runMockGuarded<T>(fn: () => Promise<ApiSuccess<T>> | ApiSuccess<T>): Promise<ApiSuccess<T>> {
  assertMockAccess();
  return await fn();
}

export async function withAuthRetry<T>(fn: () => Promise<ApiSuccess<T>> | ApiSuccess<T>): Promise<ApiSuccess<T>> {
  try {
    return await runMockGuarded(fn);
  } catch (err) {
    const status =
      err instanceof ApiRequestError
        ? err.status
        : typeof err === "object" && err && "status" in err
          ? Number((err as { status: number }).status)
          : 0;
    if (isPasswordChangeRequired(err)) {
      notifyPasswordChangeRequired();
      throw err;
    }
    if (status !== 401) throw err;
    try {
      const ok = await sharedRefresh();
      if (ok) return await runMockGuarded(fn);
    } catch (refreshErr) {
      if (isPasswordChangeRequired(refreshErr)) {
        handlePasswordChangeRequired("refresh");
        throw refreshErr;
      }
    }
    clearMemorySession();
    notifySessionExpired();
    throw err;
  }
}
