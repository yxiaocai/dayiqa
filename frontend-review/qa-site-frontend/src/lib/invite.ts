/** 与 api.md v0.3.2 一致：排除 0/O/1/I/L，至少 10 位，存大写，比对不区分大小写 */
export const INVITE_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export function normalizeInviteCode(raw: string): string {
  return raw.trim().toUpperCase();
}

export function isValidInviteCodeFormat(code: string): boolean {
  const c = normalizeInviteCode(code);
  return c.length >= 10 && [...c].every((ch) => INVITE_CODE_ALPHABET.includes(ch));
}

export const INVITE_CODE_HINT = "邀请码为至少 10 位大写字母或数字，不含 I、L、O、0、1";
