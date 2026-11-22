import { PrismaClient } from '@prisma/client';

/** 把连接串里的库名换成另一个（保留主机、账号、密码与查询参数） */
export function withDatabase(url: string, db: string): string {
  const u = new URL(url);
  u.pathname = `/${db}`;
  return u.toString();
}

export function dbNameOf(url: string): string {
  return new URL(url).pathname.replace(/^\//, '');
}

export const RUN_DB_PREFIX = 'qa_site_test_run_';

/** 在实例上以管理库（postgres）身份执行一条 DDL */
export async function adminExec(baseUrl: string, fn: (p: PrismaClient) => Promise<void>): Promise<void> {
  const p = new PrismaClient({ datasources: { db: { url: withDatabase(baseUrl, 'postgres') } } });
  try {
    await fn(p);
  } finally {
    await p.$disconnect();
  }
}

export async function dropDatabase(p: PrismaClient, name: string): Promise<void> {
  if (!name.startsWith(RUN_DB_PREFIX)) throw new Error(`拒绝删除非测试运行库：${name}`);
  try {
    await p.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
  } catch {
    await p.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${name}"`); // PG < 13 没有 FORCE
  }
}

/** 清理上次被强行中断（Ctrl-C / kill -9）遗留、且属主进程已不在的运行库 */
export async function dropStaleRunDatabases(p: PrismaClient): Promise<void> {
  const rows = await p.$queryRawUnsafe<Array<{ datname: string }>>(
    `SELECT datname FROM pg_database WHERE datname LIKE '${RUN_DB_PREFIX}%'`,
  );
  for (const { datname } of rows) {
    const pid = Number(datname.slice(RUN_DB_PREFIX.length).split('_')[0]);
    if (!Number.isInteger(pid) || pid <= 0) continue;
    let alive = true;
    try {
      process.kill(pid, 0);
    } catch (e) {
      alive = (e as NodeJS.ErrnoException).code === 'EPERM';
    }
    if (!alive) await dropDatabase(p, datname).catch(() => undefined);
  }
}
