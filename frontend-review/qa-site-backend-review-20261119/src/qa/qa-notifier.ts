import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

/**
 * 问答事件的通知写入（api.md 第 12 节，P0 五类：new_answer / new_comment / answer_accepted / acceptance_changed / acceptance_revoked；
 * member_removed 由成员模块写入）。
 *
 * 调用时机：问答模块在**事务提交之后**按最终结果调用（不按请求发出时的旧状态预先发）。
 * 只存 id（`payload: { questionId, answerId?, commentId? }`），不存标题 / 摘录 / 作者名快照：
 * 读取时按接收者**当前**权限现算（见 NotificationsService），所以隐藏 / 软删 / 退课后自然打码。
 * 通知写入失败只记日志，不让已经提交的问答操作返回 500。不通知自己；不做聚合，每次事件一条。
 */
@Injectable()
export class QaNotifier {
  private readonly logger = new Logger('QaNotifier');

  constructor(private readonly prisma: PrismaService) {}

  private async put(
    rows: Array<{
      recipientId: string; actorId: string; type: 'new_answer' | 'new_comment' | 'answer_accepted' | 'acceptance_changed' | 'acceptance_revoked';
      entityType: 'answer' | 'comment'; entityId: string; courseId: string;
      payload: { questionId: string; answerId?: string; commentId?: string };
    }>,
  ): Promise<void> {
    const data = rows.filter((r) => r.recipientId !== r.actorId);
    if (data.length === 0) return;
    try {
      await this.prisma.notification.createMany({ data });
    } catch (e) {
      this.logger.error(`写入通知失败：${(e as Error).message}`);
    }
  }

  /** 被回答：通知提问者（自己答自己的不通知） */
  async newAnswer(e: { courseId: string; questionId: string; answerId: string; actorId: string }): Promise<void> {
    const q = await this.prisma.question.findUnique({ where: { id: e.questionId }, select: { authorId: true } });
    if (!q) return;
    await this.put([{
      recipientId: q.authorId, actorId: e.actorId, type: 'new_answer', entityType: 'answer', entityId: e.answerId,
      courseId: e.courseId, payload: { questionId: e.questionId, answerId: e.answerId },
    }]);
  }

  /**
   * 被追问（第 12 节接收人规则）：
   *  - 挂在某回答下：该回答的作者；挂在问题上：该问题的全部回答者（未软删的回答的作者）；
   *  - 追问人不是提问者时，同时通知提问者；
   *  - 不通知自己；同一人只收一条。
   */
  async newComment(e: {
    courseId: string; questionId: string; answerId: string | null; commentId: string; parentId: string | null; actorId: string;
  }): Promise<void> {
    const q = await this.prisma.question.findUnique({ where: { id: e.questionId }, select: { authorId: true } });
    if (!q) return;
    const recipients = new Set<string>();
    if (e.answerId) {
      const a = await this.prisma.answer.findUnique({ where: { id: e.answerId }, select: { authorId: true } });
      if (a) recipients.add(a.authorId);
    } else {
      const as = await this.prisma.answer.findMany({
        where: { questionId: e.questionId, deletedAt: null }, select: { authorId: true }, distinct: ['authorId'],
      });
      for (const a of as) recipients.add(a.authorId);
    }
    if (e.actorId !== q.authorId) recipients.add(q.authorId);
    await this.put([...recipients].map((recipientId) => ({
      recipientId, actorId: e.actorId, type: 'new_comment' as const, entityType: 'comment' as const, entityId: e.commentId,
      courseId: e.courseId,
      payload: { questionId: e.questionId, ...(e.answerId ? { answerId: e.answerId } : {}), commentId: e.commentId },
    })));
  }

  /**
   * 采纳结果变化（采纳 / 更改 / 取消 / 因隐藏或软删被动取消）。previous / current 为变化前后的采纳回答，可能为 null：
   *  - 新被采纳者收到 answer_accepted；
   *  - 原被采纳者：被更改（又有新的采纳回答、且作者不同）收到 acceptance_changed；单纯取消 / 被动取消收到 acceptance_revoked；
   *  - 不通知自己；原、新是同一个作者时只发 answer_accepted。
   */
  async acceptanceChanged(e: {
    courseId: string; questionId: string; actorId: string;
    previousAnswerId: string | null; currentAnswerId: string | null;
  }): Promise<void> {
    const ids = [e.previousAnswerId, e.currentAnswerId].filter((x): x is string => !!x);
    if (ids.length === 0) return;
    const rows = await this.prisma.answer.findMany({ where: { id: { in: ids } }, select: { id: true, authorId: true } });
    const author = new Map(rows.map((r) => [r.id, r.authorId]));
    const out: Parameters<QaNotifier['put']>[0] = [];
    const prevAuthor = e.previousAnswerId ? author.get(e.previousAnswerId) : undefined;
    const curAuthor = e.currentAnswerId ? author.get(e.currentAnswerId) : undefined;
    if (e.currentAnswerId && curAuthor) {
      out.push({
        recipientId: curAuthor, actorId: e.actorId, type: 'answer_accepted', entityType: 'answer', entityId: e.currentAnswerId,
        courseId: e.courseId, payload: { questionId: e.questionId, answerId: e.currentAnswerId },
      });
    }
    if (e.previousAnswerId && prevAuthor && prevAuthor !== curAuthor) {
      out.push({
        recipientId: prevAuthor, actorId: e.actorId, type: e.currentAnswerId ? 'acceptance_changed' : 'acceptance_revoked',
        entityType: 'answer', entityId: e.previousAnswerId,
        courseId: e.courseId, payload: { questionId: e.questionId, answerId: e.previousAnswerId },
      });
    }
    await this.put(out);
  }
}
