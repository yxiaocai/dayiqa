import { CanActivate, ExecutionContext, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Errors } from '../common/errors/app-exception';
import { RequestWithAuth } from '../auth/decorators/auth.decorators';
import { CourseAccessService, CourseRoleName } from './course-access.service';

export const COURSE_ROLES_KEY = 'courseRoles';

export interface CourseRolesMeta {
  roles: CourseRoleName[];
  /** 路径参数名，默认依次尝试 courseId、id */
  param?: string;
}

/**
 * 声明某接口需要的课内角色，例如：
 *   @UseGuards(CourseRolesGuard) @CourseRoles('owner', 'teacher') @Get('courses/:courseId/invite-code')
 * 角色不足一律 404（已登录但无权 → 404）。
 */
export const CourseRoles = (...roles: CourseRoleName[]) =>
  SetMetadata(COURSE_ROLES_KEY, { roles } satisfies CourseRolesMeta);

/** 课内角色 Guard：需放在全局 JwtAuthGuard 之后（全局守卫先于路由守卫执行）。 */
@Injectable()
export class CourseRolesGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly access: CourseAccessService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const meta = this.reflector.getAllAndOverride<CourseRolesMeta | undefined>(COURSE_ROLES_KEY, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (!meta) return true;
    const req = ctx.switchToHttp().getRequest<RequestWithAuth & { params: Record<string, string>; courseRole?: CourseRoleName }>();
    const userId = req.auth?.user.id;
    if (!userId) throw Errors.unauthorized();
    const courseId = req.params[meta.param ?? 'courseId'] ?? req.params.id;
    const role = await this.access.assertCourseRole(userId, courseId, meta.roles);
    req.courseRole = role;
    return true;
  }
}
