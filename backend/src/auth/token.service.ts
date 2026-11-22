import { Inject, Injectable, Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { ClientType, Prisma, User } from '@prisma/client';
import { randomUUID } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { APP_CONFIG, AppConfig } from '../config/app-config';
import { generateOpaqueToken, sha256Hex, validIpOrNull } from '../common/utils/misc';

export const DAY_MS = 24 * 60 * 60 * 1000;

export type RevokeReason = 'rotated' | 'logout' | 'password' | 'admin' | 'reuse';

export interface SessionMeta {
  ip?: string;
  userAgent?: string;
}

export interface IssuedSession {
  accessToken: string;
  expiresIn: number;
  refreshToken: string;
  familyId: string;
}

type Tx = Prisma.TransactionClient | PrismaService;

/** access JWT 与 refresh（不透明、只存 SHA-256）的签发与吊销 */
@Injectable()
export class TokenService {
  private readonly logger = new Logger(TokenService.name);

  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
    @Inject(APP_CONFIG) private readonly cfg: AppConfig,
  ) {}

  /** access：载荷只含 sub / role / typ / sid（课内角色不入 JWT，文档 2.1 第 3 条） */
  signAccess(user: Pick<User, 'id' | 'role'>, sid: string): Promise<string> {
    return this.jwt.signAsync(
      { sub: user.id, role: user.role, typ: 'access', sid },
      { algorithm: 'HS256', expiresIn: this.cfg.accessTokenTtlSeconds },
    );
  }

  /** 创建一条 refresh 记录并返回明文（明文只在本次返回，库里只有哈希） */
  async createRefresh(
    tx: Tx,
    user: Pick<User, 'id'>,
    clientType: ClientType,
    familyId: string,
    meta: SessionMeta,
  ): Promise<string> {
    const refreshToken = generateOpaqueToken();
    await tx.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: sha256Hex(refreshToken),
        familyId,
        clientType,
        expiresAt: new Date(Date.now() + this.cfg.refreshTokenTtlDays * DAY_MS),
        userAgent: meta.userAgent ? meta.userAgent.slice(0, 255) : null,
        ip: validIpOrNull(meta.ip),
      },
    });
    return refreshToken;
  }

  /** 新建一个登录会话（新的 familyId） */
  async startSession(user: User, clientType: ClientType, meta: SessionMeta): Promise<IssuedSession> {
    return this.issue(this.prisma, user, clientType, randomUUID(), meta);
  }

  /** 在既有会话（familyId）内签发新的 access + refresh */
  async issue(
    tx: Tx,
    user: User,
    clientType: ClientType,
    familyId: string,
    meta: SessionMeta,
  ): Promise<IssuedSession> {
    const refreshToken = await this.createRefresh(tx, user, clientType, familyId, meta);
    const accessToken = await this.signAccess(user, familyId);
    return { accessToken, expiresIn: this.cfg.accessTokenTtlSeconds, refreshToken, familyId };
  }

  /** 吊销该用户全部未吊销的 refresh（可排除某个会话） */
  async revokeAllForUser(
    tx: Tx,
    userId: string,
    reason: RevokeReason,
    exceptFamilyId?: string | null,
  ): Promise<number> {
    const r = await tx.refreshToken.updateMany({
      where: {
        userId,
        revokedAt: null,
        ...(exceptFamilyId ? { familyId: { not: exceptFamilyId } } : {}),
      },
      data: { revokedAt: new Date(), revokedReason: reason },
    });
    return r.count;
  }

  /** 复用检测命中：吊销该用户全部会话并记告警（不含 token 内容） */
  async handleReuse(userId: string): Promise<void> {
    const n = await this.revokeAllForUser(this.prisma, userId, 'reuse');
    this.logger.warn(`检测到 refresh token 复用，已吊销用户 ${userId} 的 ${n} 条会话`);
  }
}
