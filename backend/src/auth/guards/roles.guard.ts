import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Errors } from '../../common/errors/app-exception';
import { ROLES_KEY, RequestWithAuth, RolesMeta } from '../decorators/auth.decorators';

/** 全局角色 Guard：读取 @Roles(...)；必须在 JwtAuthGuard 之后执行。 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    const meta = this.reflector.getAllAndOverride<RolesMeta | undefined>(ROLES_KEY, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (!meta) return true;
    const req = ctx.switchToHttp().getRequest<RequestWithAuth>();
    const role = req.auth?.user.role;
    if (role && meta.roles.includes(role)) return true;
    throw meta.deniedStatus === 403 ? Errors.forbidden() : Errors.notFound();
  }
}
