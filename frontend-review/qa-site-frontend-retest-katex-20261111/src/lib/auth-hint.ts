/**
 * 登录页提示只存在内存，不写 localStorage。
 * 用于 refresh 返回 403 PASSWORD_CHANGE_REQUIRED 后跳转登录页。
 */
let loginReason: string | null = null;

export const LOGIN_REASON_PASSWORD_CHANGE = "password-change";

export function setLoginReason(reason: string | null) {
  loginReason = reason;
}

export function peekLoginReason() {
  return loginReason;
}

export function consumeLoginReason() {
  const value = loginReason;
  loginReason = null;
  return value;
}
