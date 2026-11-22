import { TestCtx } from './helpers';
import { Api, Scene, scene } from './course-helpers';
import { recomputeCounts } from '../src/qa/qa-counters';

export const NIL = '00000000-0000-4000-8000-000000000000';

/** 问答 e2e 的场景封装：scene（负责人 owner / 共同授课 co / 学生 stu、stu2 / 外人 outsider / 别班老师 otherTeacher / 管理员 admin）+ 造内容的快捷方法 */
export class Qa {
  constructor(readonly ctx: TestCtx, readonly api: Api, readonly s: Scene) {}

  get cid() { return this.s.course.id; }
  get tok() { return this.s.tok; }

  /** 提问并断言 201，返回问题详情 */
  async ask(tok: string, over: Record<string, unknown> = {}) {
    const r = await this.api.post(`/courses/${this.cid}/questions`, tok, { title: '红黑树怎么旋转？', body: '插入后如何旋转', ...over });
    expect([r.status, r.body?.error]).toEqual([201, undefined]);
    return r.body.data;
  }

  async answer(qid: string, tok: string, body = '这是回答') {
    const r = await this.api.post(`/questions/${qid}/answers`, tok, { body });
    expect([r.status, r.body?.error]).toEqual([201, undefined]);
    return r.body.data;
  }

  /** 追问：target 是问题 id 或 { answerId } */
  async comment(target: string | { answerId: string }, tok: string, body = '这是追问', parentId?: string) {
    const path = typeof target === 'string' ? `/questions/${target}/comments` : `/answers/${target.answerId}/comments`;
    const r = await this.api.post(path, tok, { body, ...(parentId ? { parentId } : {}) });
    expect([r.status, r.body?.error]).toEqual([201, undefined]);
    return r.body.data;
  }

  /** 把课程改成某个状态（直接写库，绕过接口） */
  setCourseStatus(status: 'draft' | 'active' | 'archived') {
    return this.ctx.prisma.course.update({ where: { id: this.cid }, data: { status } });
  }

  /**
   * 按定义重算并断言：questions.answer_count / comment_count、各回答的 comment_count 都等于明细重算值
   * （答案「有效」= 未隐藏且未软删，口径见 qa-counters.ts）。
   */
  async expectCountsConsistent(qid: string) {
    const rc = await recomputeCounts(this.ctx.prisma, qid);
    const q = await this.ctx.prisma.question.findUniqueOrThrow({ where: { id: qid } });
    expect({ answerCount: q.answerCount, commentCount: q.commentCount }).toEqual({
      answerCount: rc.answerCount, commentCount: rc.commentCount,
    });
    const answers = await this.ctx.prisma.answer.findMany({ where: { questionId: qid }, select: { id: true, commentCount: true } });
    for (const a of answers) expect([a.id, a.commentCount]).toEqual([a.id, rc.answerCommentCounts[a.id] ?? 0]);
    return q;
  }

  /** 问题当前计数（直接读库） */
  async counts(qid: string) {
    const q = await this.ctx.prisma.question.findUniqueOrThrow({ where: { id: qid } });
    return { answerCount: q.answerCount, commentCount: q.commentCount, voteCount: q.voteCount };
  }

  question(qid: string) { return this.ctx.prisma.question.findUniqueOrThrow({ where: { id: qid } }); }
}

export async function qaScene(ctx: TestCtx, api: Api, status: 'draft' | 'active' | 'archived' = 'active') {
  return new Qa(ctx, api, await scene(ctx, status));
}

/** 断言 HTTP 状态 + 错误码（成功时 code 为 undefined） */
export function codeOf(r: any): [number, string | undefined] {
  return [r.status, r.body?.error?.code];
}
