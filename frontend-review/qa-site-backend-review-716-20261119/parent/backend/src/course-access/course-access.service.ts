import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { Errors } from '../common/errors/app-exception';
import { isUuid } from '../common/utils/misc';

/** 课内角色：owner 课程负责人 / teacher 共同授课老师 / student 学生 */
export type CourseRoleName = 'owner' | 'teacher' | 'student';

/**
 * 课内角色查询工具（供课程、问答、通知、附件等后续模块复用）。
 *
 * 口径（api.md 1.1 / auth-and-permissions.md 3.2）：
 *  - 未登录 → 401（由全局 JwtAuthGuard 负责）；
 *  - 已登录但不是该课在籍成员 / 课程不存在 / 已软删 → 一律 404 NOT_FOUND，不暴露课程是否存在；
 *  - 全局管理员在前台永远不是任何课程的成员（管理员不能任教），因此前台一律 404，后台走 /admin。
 *  - 角色不足（例如学生调用老师才能做的操作）同样 404，避免探测。
 */
@Injectable()
export class CourseAccessService {
  constructor(private readonly prisma: PrismaService) {}

  /** 返回用户在某课程里的当前角色；不是在籍成员则返回 null */
  async getCourseRole(userId: string, courseId: string): Promise<CourseRoleName | null> {
    if (!isUuid(userId) || !isUuid(courseId)) return null;

    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: { role: true },
    });
    if (!user || user.role === 'admin') return null;

    const course = await this.prisma.course.findFirst({
      where: { id: courseId, deletedAt: null },
      select: { ownerId: true },
    });
    if (!course) return null;

    const member = await this.prisma.courseMember.findFirst({
      where: { courseId, userId, deletedAt: null },
      select: { role: true },
    });
    if (course.ownerId === userId) return 'owner';
    if (!member) return null;
    return member.role === 'teacher' ? 'teacher' : 'student';
  }

  /** 负责人或共同授课老师 */
  async isCourseTeacher(userId: string, courseId: string): Promise<boolean> {
    const r = await this.getCourseRole(userId, courseId);
    return r === 'owner' || r === 'teacher';
  }

  /** 要求用户在该课程里是 allowed 之一；否则抛 404。返回实际角色。 */
  async assertCourseRole(
    userId: string,
    courseId: string,
    allowed: CourseRoleName[] = ['owner', 'teacher', 'student'],
  ): Promise<CourseRoleName> {
    const role = await this.getCourseRole(userId, courseId);
    if (!role || !allowed.includes(role)) throw Errors.notFound();
    return role;
  }
}
