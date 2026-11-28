import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import type { ClientType, User } from '@prisma/client';
import { randomUUID } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { CLOCK, Clock } from '../common/clock/clock';
import { APP_CONFIG, AppConfig } from '../config/app-config';
import { Errors } from '../common/errors/app-exception';
import { RateLimitService } from '../rate-limit/rate-limit.service';
import { hashPassword, verifyPassword } from '../common/utils/password';
import { isUuid, normalizeEmail, sha256Hex } from '../common/utils/misc';
import { IssuedSession, SessionMeta, TokenService } from './token.service';
import { ChangePasswordDto, LoginDto, RegisterDto } from './dto/auth.dto';
import { AttachmentsService } from '../uploads/attachments.service';
import { UserView, toUserView } from './user-view';

export interface SessionResult {
  user: UserView;
  accessToken: string;
  expiresIn: number;
  refreshToken: string;
  clientType: ClientType;
}

function isUniqueViolation(e: unknown): boolean {
  return typeof e === 'object' && e !== null && (e as { code?: string }).code === 'P2002';
}

@Injectable()
export class AuthService implements OnModuleInit {
  private readonly logger = new Logger(AuthService.name);
  /** 用于「账号不存在」时也跑一遍 argon2 校验，拉平存在 / 不存在的响应时间 */
  private dummyHash = '';

  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokenService,
    private readonly limits: RateLimitService,
    @Inject(APP_CONFIG) private readonly cfg: AppConfig,
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly attachments: AttachmentsService,
  ) {}

  async onModuleInit() {
    this.dummyHash = await this.hash('timing-equalizer-Passw0rd');
  }

  hash(plain: string) {
    return hashPassword(plain, {
      memoryKiB: this.cfg.argon2MemoryKiB,
      timeCost: this.cfg.argon2TimeCost,
    });
  }

  private async toResult(user: User, s: IssuedSession, clientType: ClientType): Promise<SessionResult> {
    const view = toUserView(user);
    return {
      user: { ...view, avatarUrl: await this.attachments.avatarUrlFor(view.avatarUrl) },
      accessToken: s.accessToken,
      expiresIn: s.expiresIn,
      refreshToken: s.refreshToken,
      clientType,
    };
  }

  /**
   * 3.1 注册：只能成为学生，请求里的 role 被校验管道剔除。
   * 限流（PRD v1.0.4 第 1 条）：只计失败的注册（EMAIL_TAKEN 与参数校验失败），每 IP 每小时 20 次，
   * 成功注册不计数；检查由 RegisterThrottleGuard、计数由 RegisterFailureInterceptor 完成。
   */
  async register(dto: RegisterDto, ip: string, clientType: ClientType, meta: SessionMeta) {
    const email = normalizeEmail(dto.email);
    const exists = await this.prisma.user.findFirst({ where: { email, deletedAt: null }, select: { id: true } });
    if (exists) throw Errors.conflict('EMAIL_TAKEN', '该邮箱已被注册');

    const passwordHash = await this.hash(dto.password);
    let user: User;
    try {
      user = await this.prisma.user.create({
        data: { email, passwordHash, displayName: dto.displayName, role: 'student' },
      });
    } catch (e) {
      // 并发注册同一邮箱：部分唯一索引兜底
      if (isUniqueViolation(e)) throw Errors.conflict('EMAIL_TAKEN', '该邮箱已被注册');
      throw e;
    }
    const s = await this.tokens.startSession(user, clientType, meta);
    return this.toResult(user, s, clientType);
  }

  /** 3.2 登录：存在 / 不存在的账号同一口径（同样的错误、同样的计数、同样的耗时量级） */
  async login(dto: LoginDto, ip: string, clientType: ClientType, meta: SessionMeta) {
    const email = normalizeEmail(dto.email);
    await this.limits.assertLoginAllowed(email, ip);

    const user = await this.prisma.user.findFirst({ where: { email, deletedAt: null } });
    const passwordOk = await verifyPassword(user?.passwordHash ?? this.dummyHash, dto.password);
    if (!user || !passwordOk) {
      await this.limits.recordLoginFailure(email, ip);
      throw Errors.invalidCredentials();
    }

    await this.limits.recordLoginSuccess(email);
    const updated = await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    });
    const s = await this.tokens.startSession(updated, clientType, meta);
    return this.toResult(updated, s, clientType);
  }

  /**
   * 3.3 刷新：旋转 + 复用检测。
   * 顺序：token 存在 → 模式一致 → 复用检测 → 过期 → 账号有效 → 强制改密 403 → 原子旋转。
   */
  async refresh(token: string | undefined, clientType: ClientType, meta: SessionMeta) {
    if (!token) throw Errors.invalidRefresh();
    const row = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: sha256Hex(token) },
      include: { user: true },
    });
    if (!row) throw Errors.invalidRefresh();
    // 跨模式使用一律视为无效（不吊销，避免被他人用错误模式探测来踢人下线）
    if (row.clientType !== clientType) throw Errors.invalidRefresh();

    if (row.revokedAt) {
      // 只有「已被轮换掉」的 token 再次出现才算复用（疑似被盗）；登出 / 改密 / 重置吊销的只是失效
      if (row.revokedReason === 'rotated') await this.handleRotatedReplay(row.userId, row.revokedAt);
      throw Errors.invalidRefresh();
    }
    if (row.expiresAt.getTime() <= Date.now()) throw Errors.invalidRefresh();
    if (row.user.deletedAt) throw Errors.invalidRefresh();
    // 强制改密期间 refresh 也不行（PRD v0.3.3 第 3 条），且不旋转
    if (row.user.mustChangePassword) throw Errors.passwordChangeRequired();

    const result = await this.prisma.$transaction(async (tx) => {
      // 条件更新保证并发下同一个 token 只能被成功使用一次
      const upd = await tx.refreshToken.updateMany({
        where: { id: row.id, revokedAt: null },
        data: { revokedAt: new Date(this.clock.now()), revokedReason: 'rotated' },
      });
      if (upd.count !== 1) return null;
      return this.tokens.issue(tx, row.user, clientType, row.familyId, meta);
    });
    if (!result) {
      // 并发竞争的失败方：重新读取，刚被旋转（宽限内）→ 409；否则按复用处理
      const fresh = await this.prisma.refreshToken.findUnique({ where: { id: row.id } });
      if (fresh?.revokedAt && fresh.revokedReason === 'rotated') {
        await this.handleRotatedReplay(row.userId, fresh.revokedAt);
      }
      throw Errors.invalidRefresh();
    }
    return this.toResult(row.user, result, clientType);
  }

  /**
   * 已被轮换的 refresh 再次出现（PRD v1.0.4 第 5 条）：
   *  - 旋转后在宽限秒数内：视为并发刷新，不吊销，抛 409 REFRESH_SUPERSEDED；
   *  - 超过宽限：按复用处理，吊销该用户全部会话，抛 401 INVALID_REFRESH_TOKEN。
   * 只对 revoked_reason = rotated 的 token 调用；登出 / 改密 / 重置吊销的不给宽限。
   */
  private async handleRotatedReplay(userId: string, rotatedAt: Date): Promise<never> {
    // 边界：经过时间 ≤ 10.000 秒（含正好 10 秒）算宽限内；> 10 秒按复用（PRD v1.0.5 第 2 条）
    const ageMs = this.clock.now() - rotatedAt.getTime();
    if (ageMs <= this.cfg.refreshGraceSeconds * 1000) throw Errors.refreshSuperseded();
    await this.tokens.handleReuse(userId);
    throw Errors.invalidRefresh();
  }

  /** 3.4 登出：只吊销当前这一条 refresh；幂等，token 无效也不报错、不泄露信息 */
  async logout(token: string | undefined, clientType: ClientType): Promise<void> {
    if (!token) return;
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash: sha256Hex(token), clientType, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: 'logout' },
    });
  }

  /**
   * 3.5 改密：校验原密码 → 更新密码、mustChangePassword=false、记 passwordChangedAt →
   * 吊销除当前会话外的全部 refresh → 旋转并重签当前会话。
   */
  async changePassword(
    user: User,
    sid: string | null,
    dto: ChangePasswordDto,
    headerClientType: ClientType,
    meta: SessionMeta,
  ) {
    await this.limits.assertPasswordChangeAllowed(user.id);

    const oldOk = await verifyPassword(user.passwordHash, dto.oldPassword);
    if (!oldOk) {
      await this.limits.recordPasswordChangeFailure(user.id);
      throw Errors.validation([{ field: 'oldPassword', message: '原密码错误' }], '原密码错误');
    }
    if (dto.newPassword === dto.oldPassword) {
      throw Errors.validation(
        [{ field: 'newPassword', message: '新密码不能与原密码相同' }],
        '新密码不能与原密码相同',
      );
    }
    const newHash = await this.hash(dto.newPassword);

    // 当前会话的客户端类型以会话记录为准（找不到时退回请求头）
    let clientType = headerClientType;
    if (sid && isUuid(sid)) {
      const cur = await this.prisma.refreshToken.findFirst({
        where: { familyId: sid, userId: user.id },
        orderBy: { createdAt: 'desc' },
        select: { clientType: true },
      });
      if (cur) clientType = cur.clientType;
    }

    const { updated, session } = await this.prisma.$transaction(async (tx) => {
      const familyId = sid && isUuid(sid) ? sid : randomUUID();
      const updated = await tx.user.update({
        where: { id: user.id },
        data: { passwordHash: newHash, mustChangePassword: false, passwordChangedAt: new Date() },
      });
      // 其它会话全部作废
      await this.tokens.revokeAllForUser(tx, user.id, 'password', familyId);
      // 当前会话旧 refresh 视为被轮换（若旧 token 再出现 → 复用检测）
      await tx.refreshToken.updateMany({
        where: { userId: user.id, familyId, revokedAt: null },
        data: { revokedAt: new Date(this.clock.now()), revokedReason: 'rotated' },
      });
      const session = await this.tokens.issue(tx, updated, clientType, familyId, meta);
      return { updated, session };
    });
    await this.limits.clearPasswordChangeFailures(user.id);
    return this.toResult(updated, session, clientType);
  }
}
