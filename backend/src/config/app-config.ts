/**
 * 应用配置：集中从环境变量读取并校验，启动时缺项直接报错（fail fast）。
 * 所有密钥、白名单都来自环境变量，代码里不写死。
 */
export const APP_CONFIG = Symbol('APP_CONFIG');

export interface AppConfig {
  nodeEnv: string;
  isProduction: boolean;
  port: number;
  databaseUrl: string;
  /** express 的 trust proxy 设置：false / true / 层数 / 子网字符串 */
  trustProxy: boolean | number | string;
  jwtAccessSecret: string;
  accessTokenTtlSeconds: number;
  refreshTokenTtlDays: number;
  /** CORS 与 Web 模式 CSRF 校验共用的 Origin 白名单（已规范化，无末尾斜杠） */
  corsOrigins: string[];
  cookieSecure: boolean;
  loginMaxFailures: number;
  loginCooldownMinutes: number;
  /** 每 IP 每小时允许的「失败注册」次数（成功注册不计数），PRD v1.0.4 第 1 条，默认 20 */
  registerMaxPerHour: number;
  /** 已轮换 refresh 的并发宽限秒数（PRD v1.0.4 第 5 条，默认 10）；0 表示不给宽限 */
  refreshGraceSeconds: number;
  /** 提问 / 回答 / 追问的写操作限流：同一用户每分钟次数（api.md 1.4，默认 20） */
  qaWriteMaxPerMinute: number;
  /** 搜索限流：每用户每分钟次数（api.md 第 14 节，默认 30） */
  searchMaxPerMinute: number;
  /** 申请上传：同一用户每分钟次数（api.md 1.4，默认 10） */
  uploadMaxPerMinute: number;
  /** 预签名 PUT 有效秒数 */
  uploadPutTtlSeconds: number;
  /** 本地对象存储目录（对象不公共读，只通过签名 URL 访问） */
  uploadDir: string;
  /** 签名 URL 的公网前缀（无末尾斜杠）。空则返回以 /api/v1 开头的路径 */
  uploadPublicBase: string;
  /** 匿名提问总开关（api.md 6.2）；关闭后学生传 isAnonymous=true 返回 400 VALIDATION_ERROR */
  anonymousQuestionsEnabled: boolean;
  /** argon2id 内存开销（KiB），默认 19456 = 19 MiB（权限文档要求不低于此值） */
  argon2MemoryKiB: number;
  argon2TimeCost: number;
}

function int(env: NodeJS.ProcessEnv, key: string, def: number, errors: string[], min = 1): number {
  const raw = env[key];
  if (raw === undefined || raw === '') return def;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < min) {
    errors.push(`${key} 必须是不小于 ${min} 的整数`);
    return def;
  }
  return n;
}

function parseTrustProxy(raw: string | undefined): boolean | number | string {
  if (raw === undefined || raw === '' || raw === 'false') return false;
  if (raw === 'true') return true;
  if (/^\d+$/.test(raw)) return Number(raw);
  return raw;
}

export function normalizeOrigin(o: string): string {
  return o.trim().replace(/\/+$/, '').toLowerCase();
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const errors: string[] = [];
  const nodeEnv = env.NODE_ENV || 'development';
  const isProduction = nodeEnv === 'production';

  const databaseUrl = env.DATABASE_URL || '';
  if (!databaseUrl) errors.push('缺少 DATABASE_URL');

  const jwtAccessSecret = env.JWT_ACCESS_SECRET || '';
  if (jwtAccessSecret.length < 32) errors.push('JWT_ACCESS_SECRET 至少 32 个字符');

  const corsOrigins = (env.CORS_ORIGINS || '')
    .split(',')
    .map(normalizeOrigin)
    .filter(Boolean);
  if (corsOrigins.includes('*')) errors.push('CORS_ORIGINS 不允许使用 *（需配合 credentials）');
  if (isProduction && corsOrigins.length === 0) errors.push('生产环境必须配置 CORS_ORIGINS');

  // Secure 默认开启；仅非生产环境允许显式关闭（本地纯 http 调试）
  const cookieSecure = env.COOKIE_SECURE === 'false' ? false : true;
  if (isProduction && !cookieSecure) errors.push('生产环境不得关闭 COOKIE_SECURE');

  const cfg: AppConfig = {
    nodeEnv,
    isProduction,
    port: int(env, 'PORT', 3000, errors),
    databaseUrl,
    trustProxy: parseTrustProxy(env.TRUST_PROXY),
    jwtAccessSecret,
    accessTokenTtlSeconds: int(env, 'ACCESS_TOKEN_TTL_SECONDS', 900, errors),
    refreshTokenTtlDays: int(env, 'REFRESH_TOKEN_TTL_DAYS', 7, errors),
    corsOrigins,
    cookieSecure,
    loginMaxFailures: int(env, 'LOGIN_MAX_FAILURES', 5, errors),
    loginCooldownMinutes: int(env, 'LOGIN_COOLDOWN_MINUTES', 15, errors),
    registerMaxPerHour: int(env, 'REGISTER_MAX_PER_HOUR', 20, errors),
    refreshGraceSeconds: int(env, 'REFRESH_GRACE_SECONDS', 10, errors, 0),
    qaWriteMaxPerMinute: int(env, 'QA_WRITE_MAX_PER_MINUTE', 20, errors),
    searchMaxPerMinute: int(env, 'SEARCH_MAX_PER_MINUTE', 30, errors),
    uploadMaxPerMinute: int(env, 'UPLOAD_MAX_PER_MINUTE', 10, errors),
    uploadPutTtlSeconds: int(env, 'UPLOAD_PUT_TTL_SECONDS', 900, errors),
    uploadDir: env.UPLOAD_DIR || '',
    uploadPublicBase: (env.UPLOAD_PUBLIC_BASE || '').trim().replace(/\/+$/, ''),
    anonymousQuestionsEnabled: env.ANONYMOUS_QUESTIONS_ENABLED === 'false' ? false : true,
    argon2MemoryKiB: int(env, 'ARGON2_MEMORY_KIB', 19456, errors, 19456),
    argon2TimeCost: int(env, 'ARGON2_TIME_COST', 2, errors, 2),
  };

  if (errors.length > 0) {
    throw new Error(`配置错误：\n  - ${errors.join('\n  - ')}`);
  }
  return cfg;
}
