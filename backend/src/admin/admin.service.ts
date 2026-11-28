import { Inject, Injectable, Logger } from '@nestjs/common';
import type { GlobalRole, Prisma, User } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { APP_CONFIG, AppConfig } from '../config/app-config';
import { Errors } from '../common/errors/app-exception';
import { Paged } from '../common/interceptors/response.interceptor';
import { hashPassword } from '../common/utils/password';
import { generateTemporaryPassword, isUuid, maskEmail } from '../common/utils/misc';
import { toUserView } from '../auth/user-view';
import { TokenService } from '../auth/token.service';
import { RateLimitService } from '../rate-limit/rate-limit.service';
import { AdminStatsQuery, CreateAccountDto, ListUsersQuery } from './dto/admin.dto';

@Injectable()
export class AdminService {
  private readonly logger = new Logger('Audit');

  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokenService,
    private readonly limits: RateLimitService,
    @Inject(APP_CONFIG) private readonly cfg: AppConfig,
  ) {}

  private hash(plain: string) {
    return hashPassword(plain, { memoryKiB: this.cfg.argon2MemoryKiB, timeCost: this.cfg.argon2TimeCost });
  }

  /**
   * 开通老师 / 管理员：服务端生成临时密码，mustChangePassword=true。
   * 临时密码只出现在本次返回值里，不写日志（审计行只记操作者与目标 id）。
   */
  async createAccount(role: Extract<GlobalRole, 'teacher' | 'admin'>, dto: CreateAccountDto, actorId: string) {
    const temporaryPassword = generateTemporaryPassword();
    const passwordHash = await this.hash(temporaryPassword);
    const email = dto.email;

    const exists = await this.prisma.user.findFirst({ where: { email, deletedAt: null }, select: { id: true } });
    if (exists) throw Errors.conflict('EMAIL_TAKEN', '该邮箱已被注册');

    let user: User;
    try {
      user = await this.prisma.user.create({
        data: { email, passwordHash, displayName: dto.displayName, role, mustChangePassword: true },
      });
    } catch (e) {
      if ((e as { code?: string }).code === 'P2002') throw Errors.conflict('EMAIL_TAKEN', '该邮箱已被注册');
      throw e;
    }
    this.logger.log(`管理员 ${actorId} 开通${role === 'teacher' ? '老师' : '管理员'}账号 ${user.id}（${maskEmail(email)}）`);
    return { user: toUserView(user), temporaryPassword };
  }

  /** GET /admin/users：q（邮箱 / 昵称，大小写不敏感子串）、role、分页 */
  async listUsers(q: ListUsersQuery) {
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 20;
    const where: Prisma.UserWhereInput = { deletedAt: null };
    if (q.role) where.role = q.role;
    if (q.q) {
      where.OR = [
        { email: { contains: q.q.toLowerCase(), mode: 'insensitive' } },
        { displayName: { contains: q.q, mode: 'insensitive' } },
      ];
    }
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);
    const items = rows.map((u) => ({
      id: u.id,
      email: u.email,
      displayName: u.displayName,
      role: u.role,
      mustChangePassword: u.mustChangePassword,
      lastLoginAt: u.lastLoginAt ? u.lastLoginAt.toISOString() : null,
      createdAt: u.createdAt.toISOString(),
    }));
    return new Paged(items, { page, pageSize, total });
  }

  /** GET /admin/stats。只给计数，不含标题、正文、邮箱。 */
  async stats(q: AdminStatsQuery) {
    const createdAt: Prisma.DateTimeFilter = {};
    if (q.from) {
      const d = new Date(q.from);
      if (Number.isNaN(d.getTime())) throw Errors.validation([{ field: 'from', message: '时间格式不正确' }]);
      createdAt.gte = d;
    }
    if (q.to) {
      const d = new Date(q.to);
      if (Number.isNaN(d.getTime())) throw Errors.validation([{ field: 'to', message: '时间格式不正确' }]);
      createdAt.lte = d;
    }
    if (createdAt.gte && createdAt.lte && createdAt.gte > createdAt.lte) {
      throw Errors.validation([{ field: 'from', message: 'from 不能晚于 to' }]);
    }
    const when = q.from || q.to ? { createdAt } : {};
    const [userCount, courseCount, questionCount, answerCount] = await Promise.all([
      this.prisma.user.count({ where: { deletedAt: null, ...when } }),
      this.prisma.course.count({ where: { deletedAt: null, ...when } }),
      this.prisma.question.count({ where: { deletedAt: null, ...when } }),
      this.prisma.answer.count({ where: { deletedAt: null, ...when } }),
    ]);
    return { userCount, courseCount, questionCount, answerCount };
  }

  /**
   * POST /admin/users/:id/reset-password：生成临时密码，mustChangePassword=true，
   * 作废该账号全部会话（全部端、全部 client_type）。临时密码只在响应中出现一次。
   */
  async resetPassword(targetId: string, actorId: string) {
    if (!isUuid(targetId)) throw Errors.notFound('用户不存在');
    const target = await this.prisma.user.findFirst({ where: { id: targetId, deletedAt: null } });
    if (!target) throw Errors.notFound('用户不存在');

    const temporaryPassword = generateTemporaryPassword();
    const passwordHash = await this.hash(temporaryPassword);
    const updated = await this.prisma.$transaction(async (tx) => {
      const u = await tx.user.update({
        where: { id: target.id },
        data: { passwordHash, mustChangePassword: true, passwordChangedAt: new Date() },
      });
      await this.tokens.revokeAllForUser(tx, target.id, 'admin');
      return u;
    });
    // 同时解除该账号的登录冷却，方便用户立刻用临时密码登录
    await this.limits.clearLoginCounters(target.email);
    this.logger.log(`管理员 ${actorId} 重置了用户 ${target.id} 的密码并作废其全部会话`);
    return { temporaryPassword, user: toUserView(updated) };
  }
}
