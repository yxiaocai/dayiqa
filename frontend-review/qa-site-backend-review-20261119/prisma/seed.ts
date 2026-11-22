/**
 * 种子脚本：创建第一位管理员（部署时一次性初始化，规则 1）。
 * 邮箱 / 密码 / 昵称全部取自环境变量，不写死在代码或镜像里：
 *   ADMIN_EMAIL、ADMIN_PASSWORD、ADMIN_DISPLAY_NAME（可选，默认「系统管理员」）
 * 幂等：该邮箱已存在时不覆盖密码，只提示后退出。
 * 运行：npm run db:seed
 */
import 'dotenv/config';
import { hashPassword, passwordRuleError } from '../src/common/utils/password';

async function main() {
  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || '';
  const displayName = (process.env.ADMIN_DISPLAY_NAME || '系统管理员').trim();

  const problems: string[] = [];
  if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) problems.push('ADMIN_EMAIL 缺失或格式不正确');
  const pwErr = passwordRuleError(password);
  if (pwErr) problems.push(`ADMIN_PASSWORD：${pwErr}`);
  const nameLen = [...displayName].length;
  if (nameLen < 2 || nameLen > 20) problems.push('ADMIN_DISPLAY_NAME 长度须为 2–20 字');
  if (problems.length) {
    console.error(`种子脚本未执行：\n  - ${problems.join('\n  - ')}`);
    process.exit(1);
  }

  // 先校验环境变量，再加载 Prisma Client（它自己也会读取 .env）
  const { PrismaClient } = await import('@prisma/client');
  const prisma = new PrismaClient();
  try {
    const existing = await prisma.user.findFirst({ where: { email, deletedAt: null } });
    if (existing) {
      console.log(`账号已存在（角色：${existing.role}），未做任何修改。`);
      return;
    }
    const passwordHash = await hashPassword(password);
    const user = await prisma.user.create({
      data: { email, passwordHash, displayName, role: 'admin', mustChangePassword: false },
    });
    // 注意：不打印密码
    console.log(`已创建管理员：${user.id}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error('种子脚本失败：', e instanceof Error ? e.message : 'unknown');
  process.exit(1);
});
