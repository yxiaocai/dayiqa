import { hash, verify, Algorithm } from '@node-rs/argon2';

/**
 * 密码哈希：argon2id。参数下限 memory 19 MiB、iterations 2（tech-stack.md）。
 * 种子脚本与应用共用此实现，保证哈希参数一致。
 */
export interface PasswordHashOptions {
  memoryKiB?: number;
  timeCost?: number;
}

export function hashPassword(plain: string, opts: PasswordHashOptions = {}): Promise<string> {
  return hash(plain, {
    algorithm: Algorithm.Argon2id,
    memoryCost: opts.memoryKiB ?? 19456,
    timeCost: opts.timeCost ?? 2,
    parallelism: 1,
  });
}

export async function verifyPassword(hashed: string, plain: string): Promise<boolean> {
  try {
    return await verify(hashed, plain);
  } catch {
    return false;
  }
}

/** 密码规则（规则 2）：8–64 位（按码点），须同时含字母和数字 */
export function passwordRuleError(pw: unknown): string | null {
  if (typeof pw !== 'string') return '密码必须为字符串';
  const len = [...pw].length;
  if (len < 8 || len > 64) return '密码长度须为 8–64 位';
  if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) return '密码须同时包含字母和数字';
  return null;
}
