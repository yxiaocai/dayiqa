import { createHash, randomBytes, randomInt } from 'crypto';
import { isIP } from 'net';

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(v: unknown): v is string {
  return typeof v === 'string' && UUID_RE.test(v);
}

/** 邮箱规范化：去首尾空白并转小写（规则 1） */
export function normalizeEmail(v: string): string {
  return v.trim().toLowerCase();
}

/** 按 Unicode 码点计字数（api.md 1.3 节） */
export function codePointLength(v: string): number {
  return [...v].length;
}

export function sha256Hex(v: string): string {
  return createHash('sha256').update(v, 'utf8').digest('hex');
}

/** 不透明 refresh token：32 字节随机数的 base64url（≥ 32 字节，文档 2.1） */
export function generateOpaqueToken(): string {
  return randomBytes(32).toString('base64url');
}

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const DIGITS = '23456789';

/**
 * 生成临时密码：14 位，必含字母与数字，满足 8–64 位+字母数字的复杂度规则。
 * 使用 crypto.randomInt，去掉易混淆字符。
 */
export function generateTemporaryPassword(length = 14): string {
  const all = LETTERS + DIGITS;
  const chars: string[] = [
    LETTERS[randomInt(LETTERS.length)],
    DIGITS[randomInt(DIGITS.length)],
  ];
  while (chars.length < length) chars.push(all[randomInt(all.length)]);
  // Fisher–Yates 洗牌
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

/** 仅当是合法 IP 时返回，用于写入 inet 列 */
export function validIpOrNull(ip: string | undefined | null): string | null {
  if (!ip) return null;
  return isIP(ip) ? ip : null;
}

export function maskEmail(email: string): string {
  const at = email.indexOf('@');
  if (at <= 0) return '***';
  return `${email[0]}***${email.slice(at)}`;
}

export function maskIp(ip: string | undefined): string {
  if (!ip) return '-';
  if (ip.includes('.')) {
    const parts = ip.replace(/^::ffff:/, '').split('.');
    if (parts.length === 4) return `${parts[0]}.${parts[1]}.*.*`;
  }
  const parts = ip.split(':');
  return `${parts.slice(0, 2).join(':')}:*`;
}
