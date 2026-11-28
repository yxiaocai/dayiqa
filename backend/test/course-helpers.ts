import { randomUUID } from 'crypto';
import type { Course } from '@prisma/client';
import { TestCtx, bearer, makeUser, webLogin } from './helpers';

export const INVITE_RE = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{10,16}$/;

/** 一个带常用角色的课程场景：负责人 / 共同授课 / 学生 / 外人 / 管理员 / 其它老师 */
export interface Scene {
  owner: any; co: any; stu: any; stu2: any; outsider: any; otherTeacher: any; admin: any;
  tok: Record<'owner' | 'co' | 'stu' | 'stu2' | 'outsider' | 'otherTeacher' | 'admin', string>;
  course: Course;
}

export class Api {
  constructor(private ctx: TestCtx) {}

  req(method: 'get' | 'post' | 'patch' | 'put' | 'delete', path: string, token?: string | null, body?: object, headers: Record<string, string> = {}) {
    let r = (this.ctx.http() as any)[method](`/api/v1${path}`);
    if (token) r = r.set(bearer(token));
    for (const [k, v] of Object.entries(headers)) r = r.set(k, v);
    return body === undefined ? r : r.send(body);
  }
  get = (p: string, t?: string | null) => this.req('get', p, t);
  post = (p: string, t?: string | null, b: object = {}, h: Record<string, string> = {}) => this.req('post', p, t, b, h);
  patch = (p: string, t?: string | null, b: object = {}) => this.req('patch', p, t, b);
  put = (p: string, t?: string | null, b: object = {}) => this.req('put', p, t, b);
  del = (p: string, t?: string | null) => this.req('delete', p, t);
}

export async function tokenOf(ctx: TestCtx, email: string) {
  return (await webLogin(ctx, email)).accessToken;
}

/** 直接用数据库造课程（不走接口），负责人同时写入成员表 */
export async function insertCourse(
  ctx: TestCtx, ownerId: string,
  o: { name?: string; status?: 'draft' | 'active' | 'archived'; code?: string; expiresInMs?: number; term?: string } = {},
) {
  const course = await ctx.prisma.course.create({
    data: {
      name: o.name ?? '数据结构',
      status: o.status ?? 'active',
      term: o.term ?? null,
      joinCode: o.code ?? randomCode(),
      joinCodeExpiresAt: new Date(Date.now() + (o.expiresInMs ?? 7 * 86400000)),
      ownerId, createdById: ownerId,
    },
  });
  await ctx.prisma.courseMember.create({ data: { courseId: course.id, userId: ownerId, role: 'teacher' } });
  return course;
}

const ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export function randomCode() {
  let s = '';
  for (let i = 0; i < 12; i++) s += ALPHA[Math.floor(Math.random() * ALPHA.length)];
  return s;
}

/** 直接写入一条已完成上传的附件，供归属校验用例引用（不走预签名）。 */
export async function seedReadyAttachment(ctx: TestCtx, uploaderId: string, courseId: string) {
  const id = randomUUID();
  await ctx.prisma.attachment.create({
    data: {
      id,
      uploaderId,
      courseId,
      objectKey: `c/${courseId}/${id}`,
      originalName: 'a.png',
      mimeType: 'image/png',
      sizeBytes: 68,
      status: 'ready',
    },
  });
  return id;
}

export async function addMember(
  ctx: TestCtx, courseId: string, userId: string,
  role: 'teacher' | 'student' = 'student', extra: Record<string, unknown> = {},
) {
  return ctx.prisma.courseMember.create({ data: { courseId, userId, role, ...extra } });
}

export async function scene(ctx: TestCtx, status: 'draft' | 'active' | 'archived' = 'active'): Promise<Scene> {
  const owner = await makeUser(ctx, { email: 'owner@example.com', role: 'teacher', displayName: '负责人' });
  const co = await makeUser(ctx, { email: 'co@example.com', role: 'teacher', displayName: '共同授课' });
  const otherTeacher = await makeUser(ctx, { email: 'other-t@example.com', role: 'teacher', displayName: '别班老师' });
  const stu = await makeUser(ctx, { email: 'stu@example.com', displayName: '学生甲' });
  const stu2 = await makeUser(ctx, { email: 'stu2@example.com', displayName: '学生乙' });
  const outsider = await makeUser(ctx, { email: 'outsider@example.com', displayName: '路人' });
  const admin = await makeUser(ctx, { email: 'adm@example.com', role: 'admin', displayName: '管理员' });
  const course = await insertCourse(ctx, owner.id, { status });
  await addMember(ctx, course.id, co.id, 'teacher');
  await addMember(ctx, course.id, stu.id, 'student');
  await addMember(ctx, course.id, stu2.id, 'student');
  const tok = {
    owner: await tokenOf(ctx, 'owner@example.com'),
    co: await tokenOf(ctx, 'co@example.com'),
    stu: await tokenOf(ctx, 'stu@example.com'),
    stu2: await tokenOf(ctx, 'stu2@example.com'),
    outsider: await tokenOf(ctx, 'outsider@example.com'),
    otherTeacher: await tokenOf(ctx, 'other-t@example.com'),
    admin: await tokenOf(ctx, 'adm@example.com'),
  };
  return { owner, co, stu, stu2, outsider, otherTeacher, admin, tok, course };
}
