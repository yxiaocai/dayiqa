import { Injectable } from '@nestjs/common';
import type { Notification, Prisma, User } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { Errors } from '../common/errors/app-exception';
import { Paged } from '../common/interceptors/response.interceptor';
import { isUuid } from '../common/utils/misc';
import { CourseAccessService, CourseRoleName } from '../course-access/course-access.service';
import { NotificationsQuery } from '../qa/dto/qa.dto';
import { contentVisible, questionVisible } from '../qa/qa-core';

export const INACCESSIBLE_MESSAGE = '该内容已不可访问';
export const REMOVED_MESSAGE = '你已被移出课程';
export const ANON_NAME = '匿名同学';

/**
 * 通知的读取（api.md 第 12 节）：**读取时**按接收者当前权限现算，不用写入时的快照。
 *  - 仍有权查看对应内容（仍是课内成员，且问题 / 回答 / 追问对他当前可见）：给问题标题，不给正文，`clickable: true`；
 *  - 已离开课程、或内容被隐藏 / 软删后他已无权查看：标题与摘录置空，message 为「该内容已不可访问」，`clickable: false`，
 *    不再下发问题 id、实体 id 与操作者（不得继续下发原标题或摘录）；
 *  - member_removed 自始即为通用文案「你已被移出课程」，不可点击，不含课程内问题标题；
 *  - 匿名提问者作为操作者时，学生接收者看到「匿名同学」，没有 id / 头像；本课在任老师接收者看到真名。
 */
@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService, private readonly access: CourseAccessService) {}

  private async toViews(user: User, rows: Notification[]) {
    const payloadOf = (n: Notification) => (n.payload ?? {}) as { questionId?: string; answerId?: string; commentId?: string };
    const qIds = [...new Set(rows.map((n) => payloadOf(n).questionId).filter((x): x is string => !!x))];
    const aIds = [...new Set(rows.map((n) => payloadOf(n).answerId).filter((x): x is string => !!x))];
    const cIds = [...new Set(rows.map((n) => payloadOf(n).commentId).filter((x): x is string => !!x))];
    const actorIds = [...new Set(rows.map((n) => n.actorId).filter((x): x is string => !!x))];
    const [qs, as, cs, actors] = await Promise.all([
      this.prisma.question.findMany({ where: { id: { in: qIds } } }),
      this.prisma.answer.findMany({ where: { id: { in: aIds } } }),
      this.prisma.comment.findMany({ where: { id: { in: cIds } } }),
      this.prisma.user.findMany({
        where: { id: { in: actorIds } }, select: { id: true, displayName: true, avatarUrl: true, role: true },
      }),
    ]);
    const qMap = new Map(qs.map((x) => [x.id, x]));
    const aMap = new Map(as.map((x) => [x.id, x]));
    const cMap = new Map(cs.map((x) => [x.id, x]));
    const actorMap = new Map(actors.map((x) => [x.id, x]));
    const roles = new Map<string, CourseRoleName | null>();
    const roleIn = async (courseId: string) => {
      if (!roles.has(courseId)) roles.set(courseId, await this.access.getCourseRole(user.id, courseId));
      return roles.get(courseId) ?? null;
    };

    const out = [];
    for (const n of rows) {
      const base = {
        id: n.id, type: n.type, readAt: n.readAt ? n.readAt.toISOString() : null, createdAt: n.createdAt.toISOString(),
      };
      if (n.type === 'member_removed') {
        out.push({
          ...base, entityType: null, entityId: null,
          payload: { questionId: null, questionTitle: null, excerpt: null, message: REMOVED_MESSAGE },
          actor: null, clickable: false,
        });
        continue;
      }
      const p = payloadOf(n);
      const q = p.questionId ? qMap.get(p.questionId) : undefined;
      let accessible = false;
      let isTeacher = false;
      if (q) {
        const role = await roleIn(q.courseId);
        isTeacher = role === 'owner' || role === 'teacher';
        accessible = role !== null && questionVisible(q, isTeacher, user.id);
        const a = p.answerId ? aMap.get(p.answerId) : undefined;
        const cm = p.commentId ? cMap.get(p.commentId) : undefined;
        if (accessible && p.answerId && (!a || !contentVisible(a, isTeacher, user.id))) accessible = false;
        if (accessible && p.commentId && (!cm || !contentVisible(cm, isTeacher, user.id))) accessible = false;
      }
      if (!accessible || !q) {
        out.push({
          ...base, entityType: null, entityId: null,
          payload: { questionId: null, questionTitle: null, excerpt: null, message: INACCESSIBLE_MESSAGE },
          actor: null, clickable: false,
        });
        continue;
      }
      const actor = n.actorId ? actorMap.get(n.actorId) : undefined;
      const maskActor = !!actor && q.isAnonymous && actor.id === q.authorId && !isTeacher && actor.id !== user.id;
      const actorView = !actor ? null : maskActor
        ? { id: null, displayName: null, avatarUrl: null, role: 'student', isAnonymous: true }
        : { id: actor.id, displayName: actor.displayName, avatarUrl: actor.avatarUrl, role: actor.role, isAnonymous: false };
      const who = !actor ? '有人' : maskActor ? ANON_NAME : actor.displayName;
      const message: Record<string, string> = {
        new_answer: `${who}回答了你的提问`,
        new_comment: `${who}发表了追问`,
        answer_accepted: '你的回答被采纳了',
        acceptance_changed: '提问已更换了被采纳的回答',
        acceptance_revoked: '你的回答不再是被采纳的回答',
      };
      out.push({
        ...base, entityType: n.entityType, entityId: n.entityId,
        payload: { questionId: q.id, questionTitle: q.title, excerpt: null, message: message[n.type] ?? '' },
        actor: actorView, clickable: true,
      });
    }
    return out;
  }

  async list(user: User, q: NotificationsQuery) {
    const where: Prisma.NotificationWhereInput = { recipientId: user.id, deletedAt: null };
    if (q.unread) where.readAt = null;
    const page = q.page ?? 1;
    const pageSize = q.pageSize ?? 20;
    const [rows, total, unreadCount] = await Promise.all([
      this.prisma.notification.findMany({
        where, orderBy: [{ createdAt: 'desc' }, { id: 'asc' }], skip: (page - 1) * pageSize, take: pageSize,
      }),
      this.prisma.notification.count({ where }),
      this.prisma.notification.count({ where: { recipientId: user.id, deletedAt: null, readAt: null } }),
    ]);
    return new Paged(await this.toViews(user, rows), { page, pageSize, total, unreadCount });
  }

  async unreadCount(user: User) {
    const unreadCount = await this.prisma.notification.count({
      where: { recipientId: user.id, deletedAt: null, readAt: null },
    });
    return { unreadCount };
  }

  private async own(user: User, id: string): Promise<Notification> {
    if (!isUuid(id)) throw Errors.notFound();
    const n = await this.prisma.notification.findFirst({ where: { id, recipientId: user.id, deletedAt: null } });
    if (!n) throw Errors.notFound();
    return n;
  }

  /** 标为已读（仅本人；重复调用幂等，保持第一次的已读时间） */
  async markRead(user: User, id: string) {
    const n = await this.own(user, id);
    let row = n;
    if (!n.readAt) {
      await this.prisma.notification.updateMany({ where: { id, readAt: null }, data: { readAt: new Date() } });
      row = await this.prisma.notification.findUniqueOrThrow({ where: { id } });
    }
    return (await this.toViews(user, [row]))[0];
  }

  async readAll(user: User) {
    const r = await this.prisma.notification.updateMany({
      where: { recipientId: user.id, deletedAt: null, readAt: null }, data: { readAt: new Date() },
    });
    return { updated: r.count };
  }

  async remove(user: User, id: string): Promise<void> {
    await this.own(user, id);
    await this.prisma.notification.updateMany({ where: { id, recipientId: user.id, deletedAt: null }, data: { deletedAt: new Date() } });
  }
}
