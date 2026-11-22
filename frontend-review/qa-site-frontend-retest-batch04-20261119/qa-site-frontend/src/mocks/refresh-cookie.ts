/**
 * MOCK ONLY.
 *
 * 真实环境的 refresh token 由后端设置为 HttpOnly Cookie（Path=/api/v1/auth），
 * 前端 JavaScript 根本读不到。
 *
 * mock 模式下没有真实浏览器 Cookie 与后端，这里用 sessionStorage
 * 模拟「刷新页面后 Cookie 仍在、但 access token 不在」的表现。
 * 仅限 mock，禁止改用 localStorage，也不得出现在 NEXT_PUBLIC_USE_MOCK=false 的路径中。
 */
const KEY = "qa-site.mock-refresh";

export function getMockRefreshCookie(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function setMockRefreshCookie(token: string) {
  if (typeof window === "undefined") return;
  window.sessionStorage.setItem(KEY, token);
}

export function clearMockRefreshCookie() {
  if (typeof window === "undefined") return;
  window.sessionStorage.removeItem(KEY);
}

const REVOKED_KEY = "qa-site.mock-revoked-refresh";

/** 清除浏览器里残留的 mock 会话键（含误写入 localStorage 的同名键）。不碰草稿。 */
export function clearAllMockAuthStorage() {
  if (typeof window === "undefined") return;
  for (const storage of [window.sessionStorage, window.localStorage]) {
    try {
      storage.removeItem(KEY);
      storage.removeItem(REVOKED_KEY);
    } catch {
      // 隐私模式或不可用的 storage 忽略
    }
  }
}
