import type { Prisma } from '@prisma/client';
import type { PrismaService } from '../prisma/prisma.service';

/**
 * 问答计数的维护与按定义重算（PRD v1.0.7 第 8、9 条）。
 *
 * 口径：
 *  - questions.answer_count  = 该问题下「未隐藏且未软删」的回答数；
 *  - answers.comment_count   = 该回答下「未隐藏且未软删」的追问数（只看追问自身，不看回答本身是否隐藏）；
 *  - questions.comment_count = 问题下直属追问（自身有效）+ 回答下追问（追问自身有效 **且** 所属回答有效）。
 *  所有查看者看到同一个数字，热度分也用它们。
 *
 * 并发与幂等：所有会改变「有效性」的写操作都在事务里先 `SELECT … FOR UPDATE` 锁住问题行（见 lockQuestion），
 * 在锁内重新读取目标当前状态，**只有有效性真的发生变化时**才增减，因此重复操作不会重复计数，并发操作被问题行串行化。
 */
export type Tx = Prisma.TransactionClient;

/** 锁住问题行；问题不存在返回 false */
export async function lockQuestion(tx: Tx, questionId: string): Promise<boolean> {
  const rows = await tx.$queryRaw<Array<{ id: string }>>`
    SELECT id FROM questions WHERE id = ${questionId}::uuid FOR UPDATE`;
  return rows.length > 0;
}

/** 回答「有效性」变化（隐藏 / 软删 / 取消隐藏 / 恢复）：问题的 answer_count ±1，comment_count ± 该回答下有效追问数 */
export async function adjustForAnswerValidity(
  tx: Tx,
  answer: { questionId: string; commentCount: number },
  was: boolean,
  is: boolean,
): Promise<void> {
  if (was === is) return;
  const d = is ? 1 : -1;
  await tx.question.update({
    where: { id: answer.questionId },
    data: { answerCount: { increment: d }, commentCount: { increment: d * answer.commentCount } },
  });
}

/**
 * 追问「有效性」变化。target 为问题直属追问时只动问题的 comment_count；
 * target 为回答下追问时动回答的 comment_count，且仅当该回答当前有效时才动问题的 comment_count。
 */
export async function adjustForCommentValidity(
  tx: Tx,
  comment: { questionId: string | null; answerId: string | null },
  parentAnswer: { id: string; questionId: string; hiddenAt: Date | null; deletedAt: Date | null } | null,
  was: boolean,
  is: boolean,
): Promise<void> {
  if (was === is) return;
  const d = is ? 1 : -1;
  if (comment.questionId) {
    await tx.question.update({ where: { id: comment.questionId }, data: { commentCount: { increment: d } } });
    return;
  }
  if (!parentAnswer) return;
  await tx.answer.update({ where: { id: parentAnswer.id }, data: { commentCount: { increment: d } } });
  if (!parentAnswer.hiddenAt && !parentAnswer.deletedAt) {
    await tx.question.update({ where: { id: parentAnswer.questionId }, data: { commentCount: { increment: d } } });
  }
}

export interface RecomputedCounts {
  answerCount: number;
  commentCount: number;
  /** 回答 id → 该回答下有效追问数 */
  answerCommentCounts: Record<string, number>;
}

/** 按定义从明细重算某个问题的所有计数（不写库）。e2e 用它断言增量维护的数字等于重算值；也可用于日后的修复任务。 */
export async function recomputeCounts(db: PrismaService | Tx, questionId: string): Promise<RecomputedCounts> {
  const [ac] = await db.$queryRaw<Array<{ n: bigint }>>`
    SELECT count(*) AS n FROM answers
     WHERE question_id = ${questionId}::uuid AND hidden_at IS NULL AND deleted_at IS NULL`;
  const [direct] = await db.$queryRaw<Array<{ n: bigint }>>`
    SELECT count(*) AS n FROM comments
     WHERE question_id = ${questionId}::uuid AND hidden_at IS NULL AND deleted_at IS NULL`;
  const perAnswer = await db.$queryRaw<Array<{ id: string; valid_answer: boolean; n: bigint }>>`
    SELECT a.id,
           (a.hidden_at IS NULL AND a.deleted_at IS NULL) AS valid_answer,
           count(c.id) FILTER (WHERE c.hidden_at IS NULL AND c.deleted_at IS NULL) AS n
      FROM answers a
      LEFT JOIN comments c ON c.answer_id = a.id
     WHERE a.question_id = ${questionId}::uuid
     GROUP BY a.id`;
  const answerCommentCounts: Record<string, number> = {};
  let viaAnswers = 0;
  for (const r of perAnswer) {
    answerCommentCounts[r.id] = Number(r.n);
    if (r.valid_answer) viaAnswers += Number(r.n);
  }
  return {
    answerCount: Number(ac.n),
    commentCount: Number(direct.n) + viaAnswers,
    answerCommentCounts,
  };
}
