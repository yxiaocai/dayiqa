import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Errors } from '../common/errors/app-exception';
import type { CourseRoleName } from '../course-access/course-access.service';

/**
 * 「仅负责人」接口的第二道门：放在 CourseRolesGuard（@CourseRoles('owner','teacher')）之后。
 * 非成员 / 学生已被前一道门挡成 404；走到这里的共同授课老师确实是本课成员，
 * 但无权做该操作 → 403 FORBIDDEN（api.md 5.2 / 5.6：共同授课老师调用返回 403）。
 */
@Injectable()
export class CourseOwnerOnlyGuard implements CanActivate {
  canActivate(ctx: ExecutionContext): boolean {
    const req = ctx.switchToHttp().getRequest<{ courseRole?: CourseRoleName }>();
    if (req.courseRole !== 'owner') throw Errors.forbidden('仅课程负责人可以执行该操作');
    return true;
  }
}
