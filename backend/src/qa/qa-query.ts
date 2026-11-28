import { Prisma } from '@prisma/client';
import type { PrismaService } from '../prisma/prisma.service';

/**
 * 问题列表的取数：先用一条原生 SQL 按「可见性 + 筛选 + 排序」取出当页的 id 与总数，再按 id 顺序装配视图。
 * 热度分（api.md 第 6 节）在 SQL 里按查询时刻计算，不落库：
 *   hot = (vote*3 + answer*2 + comment + view*0.05) / (age_hours + 2)^1.5，answer / comment 是「有效内容」计数。
 */
export type ClassFilter = { kind: 'all' } | { kind: 'none' } | { kind: 'id'; id: string };
export type ListSort = 'pinned_activity' | 'latest' | 'hot' | 'unsolved' | 'search' | 'queue';

export interface QuestionListSpec {
  viewerId: string;
  /** 调用者任教的课程（可看隐藏）/ 在读的课程（隐藏的只有自己的可见） */
  teacherCourseIds: string[];
  studentCourseIds: string[];
  courseId?: string;
  classFilter?: ClassFilter;
  tag?: string;
  status?: 'open' | 'answered' | 'closed' | 'hidden';
  authorId?: string;
  includeDeleted?: boolean;
  /** 子串搜索（大小写不敏感，标题 + 正文；% _ \\ 按字面处理） */
  search?: string;
  /** 后台：不做课程成员 / 隐藏可见性限制（含全部未删课程） */
  admin?: boolean;
  sort: ListSort;
  page: number;
  pageSize: number;
  now: Date;
}

export async function queryQuestionIds(
  prisma: PrismaService,
  s: QuestionListSpec,
): Promise<{ ids: string[]; total: number }> {
  const T = s.teacherCourseIds;
  const S = s.studentCourseIds;
  const conds: Prisma.Sql[] = [
    s.admin
      ? Prisma.sql`EXISTS (SELECT 1 FROM courses c WHERE c.id = q.course_id AND c.deleted_at IS NULL)`
      : Prisma.sql`(q.course_id = ANY(${T}::uuid[]) OR (q.course_id = ANY(${S}::uuid[]) AND (q.hidden_at IS NULL OR q.author_id = ${s.viewerId}::uuid)))`,
  ];
  if (s.search !== undefined) {
    const like = `%${s.search.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
    conds.push(Prisma.sql`(q.title ILIKE ${like} ESCAPE '\\' OR q.body ILIKE ${like} ESCAPE '\\')`);
  }
  if (!s.includeDeleted) conds.push(Prisma.sql`q.deleted_at IS NULL`);
  if (s.courseId) conds.push(Prisma.sql`q.course_id = ${s.courseId}::uuid`);
  if (s.classFilter?.kind === 'id') conds.push(Prisma.sql`q.class_id = ${s.classFilter.id}::uuid`);
  if (s.classFilter?.kind === 'none') conds.push(Prisma.sql`q.class_id IS NULL`);
  if (s.tag) {
    conds.push(Prisma.sql`EXISTS (SELECT 1 FROM question_tags qt WHERE qt.question_id = q.id AND qt.tag_id = ${s.tag}::uuid)`);
  }
  if (s.status === 'hidden') conds.push(Prisma.sql`q.hidden_at IS NOT NULL`);
  else if (s.status) conds.push(Prisma.sql`q.hidden_at IS NULL AND q.status = ${s.status}::question_status`);
  if (s.authorId) {
    // 匿名提问：学生只能按「自己」过滤到，不能靠 authorId 过滤探测他人的匿名提问
    conds.push(Prisma.sql`q.author_id = ${s.authorId}::uuid AND (NOT q.is_anonymous OR q.author_id = ${s.viewerId}::uuid OR q.course_id = ANY(${T}::uuid[]))`);
  }
  if (s.sort === 'unsolved' || s.sort === 'queue') {
    conds.push(Prisma.sql`q.status = 'open'::question_status AND q.accepted_answer_id IS NULL AND q.hidden_at IS NULL`);
  }
  const where = Prisma.join(conds, ' AND ');

  let order: Prisma.Sql;
  switch (s.sort) {
    case 'pinned_activity':
      order = Prisma.sql`(q.pinned_at IS NOT NULL) DESC, q.pinned_at DESC NULLS LAST, q.last_activity_at DESC, q.id`;
      break;
    case 'hot':
      order = Prisma.sql`(q.vote_count * 3 + q.answer_count * 2 + q.comment_count + q.view_count * 0.05)
        / power(GREATEST(extract(epoch FROM (${s.now}::timestamptz - q.created_at)) / 3600.0, 0) + 2, 1.5) DESC, q.created_at DESC, q.id`;
      break;
    case 'search': {
      const like = `%${(s.search ?? '').replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
      order = Prisma.sql`(q.title ILIKE ${like} ESCAPE '\\') DESC, q.created_at DESC, q.id`;
      break;
    }
    case 'queue':
      order = Prisma.sql`q.created_at ASC, q.id`;
      break;
    default:
      order = Prisma.sql`q.created_at DESC, q.id`;
  }
  const offset = (s.page - 1) * s.pageSize;
  const ids = await prisma.$queryRaw<Array<{ id: string }>>`
    SELECT q.id FROM questions q WHERE ${where} ORDER BY ${order} LIMIT ${s.pageSize} OFFSET ${offset}`;
  const [{ n }] = await prisma.$queryRaw<Array<{ n: number }>>`
    SELECT count(*)::int AS n FROM questions q WHERE ${where}`;
  return { ids: ids.map((r) => r.id), total: n };
}
