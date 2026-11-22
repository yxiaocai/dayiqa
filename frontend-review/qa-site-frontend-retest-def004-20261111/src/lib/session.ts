/**
 * 访问令牌与当前用户只存在内存（模块变量）。
 * 刷新令牌由后端以 HttpOnly Cookie（Path=/api/v1/auth）下发，前端不读写。
 * 禁止使用 localStorage / sessionStorage 存放任何令牌或会话（编辑器草稿另见 src/lib/drafts.ts，只存文本和附件 id）。
 *
 * 多客户端抽象（Web MVP 只实现 Cookie 模式）：
 * - Web（默认）：refresh 走 HttpOnly Cookie + credentials + X-Requested-With；响应体不含 refreshToken。
 * - 小程序 / App（日后）：请求头 X-Client-Type: miniprogram|app，响应体带 refreshToken，
 *   放入平台安全存储，刷新时用请求体 { refreshToken }，不读 Cookie。
 * 换客户端时只需在 auth 层按 clientType 选择凭证读写，本模块仍然只保存 access token 与 user。
 */
import type { User } from "@/lib/types";

let accessToken: string | null = null;
let currentUser: User | null = null;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((fn) => fn());
}

export function getAccessToken(): string | null {
  return accessToken;
}

export function getCurrentUser(): User | null {
  return currentUser;
}

export function setSession(session: { accessToken: string; user: User }) {
  accessToken = session.accessToken;
  currentUser = session.user;
  emit();
}

export function setAccessToken(token: string) {
  accessToken = token;
}

export function patchCurrentUser(user: User) {
  currentUser = user;
  emit();
}

export function clearMemorySession() {
  accessToken = null;
  currentUser = null;
  emit();
}

export function subscribeSession(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
