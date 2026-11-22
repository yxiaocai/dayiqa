import type { Answer, Comment, Question } from "@/lib/types";
import { listQuestions } from "@/lib/api/questions";
import { listAnswers } from "@/lib/api/answers";
import { listComments } from "@/lib/api/comments";

export type ModerationAnswer = Answer & { questionTitle: string };
export type ModerationComment = Comment & { questionId: string; questionTitle: string };

export interface CourseModerationContent {
  questions: Question[];
  answers: ModerationAnswer[];
  comments: ModerationComment[];
}

const isFlagged = (x: { hiddenAt?: string | null; deletedAt?: string | null }) => !!x.hiddenAt || !!x.deletedAt;

function flattenComments(list: Comment[]): Comment[] {
  return list.flatMap((c) => [c, ...flattenComments(c.replies ?? [])]);
}

/**
 * 教师管理入口：某课程内被隐藏/软删的问题、回答、追问，以及置顶的问题。
 * 以 api.md 现有列表接口组合：老师在列表中能看到隐藏内容（第 7、8 节）。
 * 软删内容：问题、回答、追问列表均传 includeDeleted=true（规则 v1.0.7 第 10 条，仅本课老师）。
 */
export async function listCourseModeration(courseId: string): Promise<CourseModerationContent> {
  const res = await listQuestions({ courseId, pageSize: 50, includeDeleted: true });
  const all = res.data;
  const questions = all.filter((q) => q.status === "hidden" || q.deletedAt || q.pinnedAt);
  const answers: ModerationAnswer[] = [];
  const comments: ModerationComment[] = [];
  await Promise.all(
    all.map(async (q) => {
      const ans = await listAnswers(q.id, "createdAt", { includeDeleted: true });
      for (const a of ans.data) if (isFlagged(a)) answers.push({ ...a, questionTitle: q.title });
      const qc = await listComments({ questionId: q.id, includeDeleted: true });
      for (const c of flattenComments(qc.data)) if (isFlagged(c)) comments.push({ ...c, questionId: q.id, questionTitle: q.title });
      await Promise.all(
        ans.data.map(async (a) => {
          const ac = await listComments({ answerId: a.id, includeDeleted: true });
          for (const c of flattenComments(ac.data)) if (isFlagged(c)) comments.push({ ...c, questionId: q.id, questionTitle: q.title });
        }),
      );
    }),
  );
  const byTime = (a: { createdAt: string }, b: { createdAt: string }) => +new Date(b.createdAt) - +new Date(a.createdAt);
  return { questions, answers: answers.sort(byTime), comments: comments.sort(byTime) };
}
