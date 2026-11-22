import { CanActivate, ExecutionContext, Inject, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../../prisma/prisma.service';
import { Errors } from '../../common/errors/app-exception';
import { isUuid } from '../../common/utils/misc';
import { ALLOW_WHEN_MUST_CHANGE, IS_PUBLIC, RequestWithAuth } from '../decorators/auth.decorators';

interface AccessPayload {
  sub: string;
  role: string;
  typ: string;
  sid?: string;
  iat: number;
  exp: number;
}

/**
 * 全局 JWT Guard。
 *  - 只读 Authorization: Bearer，绝不读 Cookie（api.md 2.1 第 1 条）；
 *  - 每次请求回库取用户：账号被注销 → 401；角色以数据库为准；
 *  - access 里的 sid（会话标识）必须仍对应一条有效 refresh：登出 / 改密作废其它会话 / 管理员重置 / 复用检测吊销后，
 *    相应会话的 access 立即失效（不必等 15 分钟自然过期）；
 *  - mustChangePassword 为 true 时，除标注 @AllowWhenMustChangePassword 的接口外一律 403 PASSWORD_CHANGE_REQUIRED。
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    @Inject(PrismaService) private readonly prisma: PrismaService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const handlerTargets = [ctx.getHandler(), ctx.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, handlerTargets)) return true;

    const req = ctx.switchToHttp().getRequest<RequestWithAuth>();
    const header = req.headers.authorization;
    if (!header || !/^Bearer\s+\S+$/i.test(header)) throw Errors.unauthorized();
    const token = header.replace(/^Bearer\s+/i, '');

    let payload: AccessPayload;
    try {
      payload = await this.jwt.verifyAsync<AccessPayload>(token, { algorithms: ['HS256'] });
    } catch {
      throw Errors.unauthorized('登录已过期，请重新登录');
    }
    if (payload.typ !== 'access' || !isUuid(payload.sub)) throw Errors.unauthorized();

    const user = await this.prisma.user.findFirst({ where: { id: payload.sub, deletedAt: null } });
    if (!user) throw Errors.unauthorized();
    if (!isUuid(payload.sid)) throw Errors.unauthorized();
    const liveSession = await this.prisma.refreshToken.findFirst({
      where: { familyId: payload.sid, userId: user.id, revokedAt: null, expiresAt: { gt: new Date() } },
      select: { id: true },
    });
    if (!liveSession) throw Errors.unauthorized('登录已过期，请重新登录');

    req.auth = { user, sid: payload.sid };

    if (
      user.mustChangePassword &&
      !this.reflector.getAllAndOverride<boolean>(ALLOW_WHEN_MUST_CHANGE, handlerTargets)
    ) {
      throw Errors.passwordChangeRequired();
    }
    return true;
  }
}
