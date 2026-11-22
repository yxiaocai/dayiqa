import { randomInt } from 'crypto';

/** 邀请码字符集（PRD 规则 3）：排除 0 / O / 1 / I / L */
export const INVITE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const INVITE_CODE_LENGTH = 12; // 规则要求 ≥ 10 位，数据库 CHECK 为 10–16 位
export const DEFAULT_INVITE_DAYS = 7;
export const MAX_INVITE_DAYS = 365;

/** 用 crypto.randomInt 生成，无取模偏差 */
export function generateInviteCode(): string {
  let s = '';
  for (let i = 0; i < INVITE_CODE_LENGTH; i++) s += INVITE_ALPHABET[randomInt(INVITE_ALPHABET.length)];
  return s;
}

/** 比对前规范化：去首尾空白并转大写（存储统一大写，比对不区分大小写） */
export function normalizeInviteCode(raw: string): string {
  return raw.trim().toUpperCase();
}

/** 形状合法（字符集 + 10–16 位）；不合法的输入一定不会命中任何课程，直接按「无效」处理，省一次查库 */
export function isWellFormedInviteCode(code: string): boolean {
  return new RegExp(`^[${INVITE_ALPHABET}]{10,16}$`).test(code);
}
