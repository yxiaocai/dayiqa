import type { Course, CourseMember, Prisma, User } from '@prisma/client';

/** 课内角色（接口层）：owner 由 course.ownerId === userId 计算 */
export type MyRole = 'owner' | 'teacher' | 'student';

export const courseInclude = {
  owner: { select: { id: true, displayName: true, avatarUrl: true, role: true } },
  _count: {
    select: {
      members: { where: { deletedAt: null } },
      questions: { where: { deletedAt: null } },
    },
  },
} satisfies Prisma.CourseInclude;

export type CourseRow = Prisma.CourseGetPayload<{ include: typeof courseInclude }>;

export interface ViewOpts {
  myRole: MyRole | null;
  /** 是否输出邀请码：任课老师（负责人 / 共同授课）与管理后台可见，学生不可见 */
  withInviteCode: boolean;
  /** 在籍学生数（单独统计） */
  studentCount: number;
  /** 管理后台额外输出 deletedAt */
  admin?: boolean;
}

/** api.md 5.2 课程详情 / 列表项 */
export function toCourseView(c: CourseRow, o: ViewOpts) {
  const view: Record<string, unknown> = {
    id: c.id,
    name: c.name,
    description: c.description,
    term: c.term,
    status: c.status,
    myRole: o.myRole,
    owner: {
      id: c.owner.id,
      displayName: c.owner.displayName,
      avatarUrl: c.owner.avatarUrl,
      role: c.owner.role,
      isAnonymous: false,
    },
    studentCount: o.studentCount,
    memberCount: c._count.members,
    questionCount: c._count.questions,
    createdAt: c.createdAt.toISOString(),
    updatedAt: c.updatedAt.toISOString(),
  };
  if (o.withInviteCode) {
    view.inviteCode = { code: c.joinCode, expiresAt: c.joinCodeExpiresAt.toISOString() };
  }
  if (o.admin) view.deletedAt = c.deletedAt ? c.deletedAt.toISOString() : null;
  return view;
}

type MemberWithUser = CourseMember & {
  user: Pick<User, 'id' | 'displayName' | 'avatarUrl' | 'role' | 'email'>;
};

/** api.md 5.5 成员条目；邮箱只给负责人与共同授课老师看 */
export function toMemberView(m: MemberWithUser, course: Pick<Course, 'ownerId'>, viewerIsTeacher: boolean) {
  const role: MyRole = m.userId === course.ownerId ? 'owner' : m.role === 'teacher' ? 'teacher' : 'student';
  const user: Record<string, unknown> = {
    id: m.user.id,
    displayName: m.user.displayName,
    avatarUrl: m.user.avatarUrl,
    role: m.user.role,
  };
  if (viewerIsTeacher) user.email = m.user.email;
  return {
    user,
    role,
    classId: m.classId,
    joinedAt: m.joinedAt.toISOString(),
    status: m.deletedAt ? 'removed' : 'active',
    removalKind: m.deletedAt ? m.removalKind : null,
    deletedAt: m.deletedAt ? m.deletedAt.toISOString() : null,
  };
}
