import { SetMetadata, createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import type { GlobalRole, User } from '@prisma/client';

/** 公开接口（不要求 Bearer）。默认所有接口都要求登录。 */
export const IS_PUBLIC = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC, true);

/** 强制改密期间仍允许调用的接口（仅 change-password / users/me；logout 本身是公开接口） */
export const ALLOW_WHEN_MUST_CHANGE = 'allowWhenMustChange';
export const AllowWhenMustChangePassword = () => SetMetadata(ALLOW_WHEN_MUST_CHANGE, true);

/**
 * 全局角色限制。已登录但角色不符：默认返回 404 NOT_FOUND（「已登录但无权 → 404」口径，
 * 不暴露该入口存在）；个别规则明文要求 403 的接口用 { deniedStatus: 403 }。
 */
export const ROLES_KEY = 'requiredRoles';
export interface RolesMeta {
  roles: GlobalRole[];
  deniedStatus: 403 | 404;
}
export const Roles = (roles: GlobalRole[], opts: { deniedStatus?: 403 | 404 } = {}) =>
  SetMetadata(ROLES_KEY, { roles, deniedStatus: opts.deniedStatus ?? 404 } satisfies RolesMeta);

export interface AuthContext {
  user: User;
  /** access JWT 的 sid：当前登录会话（设备）标识 */
  sid: string | null;
}

export type RequestWithAuth = Request & { auth?: AuthContext };

export const CurrentAuth = createParamDecorator((_d: unknown, ctx: ExecutionContext): AuthContext => {
  const req = ctx.switchToHttp().getRequest<RequestWithAuth>();
  return req.auth as AuthContext;
});
