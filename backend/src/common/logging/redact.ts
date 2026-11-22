/**
 * 日志脱敏：任何写入日志的文本都先过这里。
 * 规则：
 *  1. 键值形式的敏感字段（password / temporaryPassword / token / authorization / cookie / secret 等）整体替换；
 *  2. JWT（三段 base64url）整体替换；
 *  3. refresh token 形态（Set-Cookie 里的 refresh_token=…）替换；
 *  4. 邮箱只保留首字符与域名（a***@example.com），避免日志里出现完整个人信息。
 */
const SENSITIVE_KEY =
  '(?:temporaryPassword|oldPassword|newPassword|password|passwd|pwd|refreshToken|accessToken|refresh_token|access_token|token|authorization|cookie|set-cookie|secret|passwordHash|password_hash)';

const KV_RE = new RegExp(
  `(["']?${SENSITIVE_KEY}["']?\\s*[:=]\\s*)(?:"(?:[^"\\\\]|\\\\.)*"|'(?:[^'\\\\]|\\\\.)*'|Bearer\\s+[^\\s,;}]+|[^\\s,;}&"']+)`,
  'gi',
);
const JWT_RE = /eyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]*/g;
const BEARER_RE = /Bearer\s+[A-Za-z0-9._~+/=-]{8,}/gi;
const EMAIL_RE = /([A-Za-z0-9._%+-])[A-Za-z0-9._%+-]*@([A-Za-z0-9.-]+\.[A-Za-z]{2,})/g;
const ARGON_RE = /\$argon2[a-z]*\$[^\s"']+/g;

export function redactText(input: string): string {
  return input
    .replace(KV_RE, '$1[REDACTED]')
    .replace(ARGON_RE, '[REDACTED_HASH]')
    .replace(JWT_RE, '[REDACTED_JWT]')
    .replace(BEARER_RE, 'Bearer [REDACTED]')
    .replace(EMAIL_RE, '$1***@$2');
}

export function redactAny(v: unknown): string {
  if (typeof v === 'string') return redactText(v);
  if (v instanceof Error) return redactText(`${v.name}: ${v.message}${v.stack ? `\n${v.stack}` : ''}`);
  try {
    return redactText(JSON.stringify(v));
  } catch {
    return '[unserializable]';
  }
}
