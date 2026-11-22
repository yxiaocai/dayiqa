/**
 * Mock access / refresh 吊销登记。
 * 登出、改密、管理员重置后旧 access 立即失效（401）。
 * 页面刷新会清空内存映射，refresh 仍可凭未吊销的 mock cookie 恢复。
 */

const REVOKED_REFRESH_KEY = "qa-site.mock-revoked-refresh";

const accessToUser = new Map<string, string>();

function readRevoked(): string[] {
  if (typeof sessionStorage === "undefined") return [];
  try {
    const raw = sessionStorage.getItem(REVOKED_REFRESH_KEY);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

function writeRevoked(tokens: string[]) {
  if (typeof sessionStorage === "undefined") return;
  sessionStorage.setItem(REVOKED_REFRESH_KEY, JSON.stringify(tokens.slice(-200)));
}

export function issueMockAccess(userId: string): string {
  const token = `mock-access-${userId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  accessToUser.set(token, userId);
  return token;
}

export function isMockAccessValid(token: string | null | undefined): boolean {
  return !!token && accessToUser.has(token);
}

export function revokeMockAccess(token: string | null | undefined) {
  if (token) accessToUser.delete(token);
}

export function revokeMockAccessForUser(userId: string, keep?: string) {
  for (const [token, uid] of accessToUser) {
    if (uid === userId && token !== keep) accessToUser.delete(token);
  }
}

export function isMockRefreshRevoked(token: string | null | undefined): boolean {
  if (!token) return false;
  return readRevoked().includes(token);
}

export function revokeMockRefresh(token: string | null | undefined) {
  if (!token) return;
  const list = readRevoked();
  if (!list.includes(token)) {
    list.push(token);
    writeRevoked(list);
  }
}

export function revokeAllMockRefreshForUser(userId: string, refreshTokens: Record<string, string>) {
  for (const [token, uid] of Object.entries(refreshTokens)) {
    if (uid === userId) revokeMockRefresh(token);
  }
}
