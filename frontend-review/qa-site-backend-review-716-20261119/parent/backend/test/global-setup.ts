import { execFileSync } from 'child_process';
import { randomBytes } from 'crypto';
import { PrismaClient } from '@prisma/client';
import * as path from 'path';
import { TEST_BASE_DATABASE_URL } from './env';
import { RUN_DB_PREFIX, adminExec, dbNameOf, dropStaleRunDatabases, withDatabase } from './db-isolation';

/**
 * 跑测试前：确保本机 PostgreSQL 在运行 → 为「本次运行」新建独立数据库 → 在空库上 `prisma migrate deploy`
 * 执行全部迁移（含手写的部分唯一索引 / pg_trgm SQL），保证迁移能在空库跑通。
 *
 * 为什么是独立数据库：以前所有运行共用 qa_site_test，并在开头 DROP SCHEMA public；两个 `npm test`
 * （例如开发者和测试同事同时跑）会互相把对方正在用的表删掉，表现为大面积 `relation "users" does not exist`
 * 以及种子脚本在第二次调用时退出码 1。现在每次运行一个库（库名带 pid + 随机串），互不影响，跑完删除。
 *
 * 只会操作名称含 "test" 的库。QA_TEST_SHARED_DB=1 退回旧行为（见 env.ts）。SKIP_LOCAL_PG=1 跳过本机 PG 启动。
 */
export default async function globalSetup() {
  const root = path.resolve(__dirname, '..');
  const baseName = dbNameOf(TEST_BASE_DATABASE_URL);
  if (!/test/i.test(baseName)) {
    throw new Error(`拒绝在名称不含 "test" 的数据库（${baseName}）上运行测试`);
  }
  if (process.env.SKIP_LOCAL_PG !== '1') {
    // local-pg.sh 内部带文件锁，多个进程同时启动不会互相踩（初始化数据目录 / 创建库）
    execFileSync(path.join(root, 'scripts/local-pg.sh'), ['start'], { stdio: 'inherit' });
  }

  let runUrl = TEST_BASE_DATABASE_URL;
  if (process.env.QA_TEST_SHARED_DB === '1') {
    const prisma = new PrismaClient({ datasources: { db: { url: TEST_BASE_DATABASE_URL } } });
    try {
      await prisma.$executeRawUnsafe('DROP SCHEMA IF EXISTS public CASCADE');
      await prisma.$executeRawUnsafe('CREATE SCHEMA public');
    } finally {
      await prisma.$disconnect();
    }
  } else {
    const name = `${RUN_DB_PREFIX}${process.pid}_${randomBytes(4).toString('hex')}`;
    await adminExec(TEST_BASE_DATABASE_URL, async (p) => {
      await dropStaleRunDatabases(p);
      await p.$executeRawUnsafe(`CREATE DATABASE "${name}"`);
    });
    runUrl = withDatabase(TEST_BASE_DATABASE_URL, name);
    // globalTeardown 与测试文件（setupFiles 里的 env.ts）都从这个变量读取本次运行的库
    process.env.QA_TEST_RUN_DATABASE_URL = runUrl;
  }

  execFileSync(path.join(root, 'node_modules/.bin/prisma'), ['migrate', 'deploy'], {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, DATABASE_URL: runUrl },
  });
}
