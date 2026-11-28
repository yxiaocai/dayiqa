import { randomUUID } from 'crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { Attachment, AttachmentTargetType, Prisma, User } from '@prisma/client';
import { CLOCK, Clock } from '../common/clock/clock';
import { AppException, Errors } from '../common/errors/app-exception';
import { isUuid } from '../common/utils/misc';
import { APP_CONFIG, AppConfig } from '../config/app-config';
import { CourseAccessService } from '../course-access/course-access.service';
import { PrismaService } from '../prisma/prisma.service';
import { contentVisible, questionVisible } from '../qa/qa-core';
import { RateLimitService } from '../rate-limit/rate-limit.service';
import { PresignDto } from './dto/upload.dto';
import { ObjectStorage } from './object-storage';
import { IMAGE_MIME_EXT, MAX_IMAGE_BYTES, MAX_IMAGES_PER_DOC, sniffImage } from './sniff';

export type BindTarget = { type: AttachmentTargetType; id: string };
type Db = PrismaService | Prisma.TransactionClient;

const PENDING_TTL_MS = 24 * 60 * 60_000;

export interface AttachmentPublic {
  id: string;
  filename: string;
  contentType: string;
  size: number;
  url: string;
  urlExpiresAt: string;
}

/**
 * 附件：三步上传（presign → PUT 对象 → complete）、签名读取、软删，
 * 以及保存 Markdown 时的归属校验（400 ATTACHMENT_INVALID，不区分原因）。
 */
@Injectable()
export class AttachmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: ObjectStorage,
    private readonly access: CourseAccessService,
    private readonly rate: RateLimitService,
    @Inject(APP_CONFIG) private readonly cfg: AppConfig,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  private invalid(): AppException {
    return new AppException(400, 'ATTACHMENT_INVALID', '附件无效');
  }

  /** 机会性清理超过 24 小时仍 pending 的记录（api.md 13.2）。失败不影响本次请求。 */
  private async sweepPending(): Promise<void> {
    const cutoff = new Date(this.clock.now() - PENDING_TTL_MS);
    const old = await this.prisma.attachment.findMany({
      where: { status: 'pending', deletedAt: null, createdAt: { lt: cutoff } },
      select: { id: true, objectKey: true },
      take: 50,
    });
    for (const row of old) {
      await this.storage.remove(row.objectKey);
      await this.prisma.attachment.update({
        where: { id: row.id },
        data: { status: 'aborted', deletedAt: new Date(this.clock.now()) },
      });
    }
  }

  private presentationName(raw: string): string {
    const base = raw.replace(/\\/g, '/').split('/').pop() ?? '';
    const cleaned = base.replace(/[\u0000-\u001f\u007f]/g, '').trim();
    if (!cleaned || cleaned === '.' || cleaned === '..') {
      throw Errors.validation([{ field: 'filename', message: '文件名不合法' }]);
    }
    if (Buffer.byteLength(cleaned, 'utf8') > 255) {
      throw Errors.validation([{ field: 'filename', message: '文件名过长' }]);
    }
    return cleaned;
  }

  /** POST /uploads/presign。非成员 404；归档 409；超限 413；类型 / 扩展名不符 415。 */
  async presign(user: User, dto: PresignDto) {
    if (!isUuid(dto.courseId)) throw Errors.notFound();
    const course = await this.prisma.course.findFirst({
      where: { id: dto.courseId, deletedAt: null },
      select: { status: true },
    });
    if (!course) throw Errors.notFound();
    const role = await this.access.getCourseRole(user.id, dto.courseId);
    if (!role) throw Errors.notFound();
    if (course.status === 'archived') {
      throw new AppException(409, 'INVALID_STATE', '课程已归档，只读，不能进行该操作');
    }
    if (!Number.isInteger(dto.size) || dto.size < 1) {
      throw Errors.validation([{ field: 'size', message: '文件不能为空' }]);
    }
    if (dto.size > MAX_IMAGE_BYTES) {
      throw new AppException(413, 'FILE_TOO_LARGE', '单张图片不能超过 5 MB');
    }
    const contentType = dto.contentType.trim().toLowerCase();
    const allowedExt = IMAGE_MIME_EXT[contentType];
    if (!allowedExt) {
      throw new AppException(415, 'FILE_TYPE_NOT_ALLOWED', '只允许 JPG、PNG、WebP、GIF 图片');
    }
    const filename = this.presentationName(dto.filename);
    const dot = filename.lastIndexOf('.');
    const ext = dot > 0 ? filename.slice(dot).toLowerCase() : '';
    if (!allowedExt.includes(ext)) {
      throw new AppException(415, 'FILE_TYPE_NOT_ALLOWED', '扩展名与文件类型不一致');
    }

    await this.rate.consume(
      `upload:${user.id}`,
      this.cfg.uploadMaxPerMinute,
      60_000,
      '上传过于频繁，请稍后再试',
    );
    await this.sweepPending();

    const id = randomUUID();
    const objectKey = this.storage.objectKey(dto.courseId, id);
    await this.prisma.attachment.create({
      data: {
        id,
        uploaderId: user.id,
        courseId: dto.courseId,
        objectKey,
        originalName: filename,
        mimeType: contentType,
        sizeBytes: dto.size,
        status: 'pending',
      },
    });
    const link = this.storage.sign(id, 'put', this.cfg.uploadPutTtlSeconds);
    return {
      attachmentId: id,
      uploadUrl: link.url,
      method: 'PUT' as const,
      headers: { 'Content-Type': contentType },
      expiresAt: link.expiresAt,
    };
  }

  /** 预签名 PUT 落地。只接受与申请一致的大小和 Content-Type，不在这里改状态。 */
  async receivePut(id: string, token: unknown, contentTypeHeader: string | undefined, body: Buffer): Promise<void> {
    if (!this.storage.verify(id, token, 'put')) {
      throw Errors.unauthorized('上传地址无效或已过期');
    }
    if (!isUuid(id)) throw Errors.notFound();
    const row = await this.prisma.attachment.findUnique({ where: { id } });
    if (!row || row.deletedAt) throw Errors.notFound();
    if (row.status !== 'pending') {
      throw new AppException(409, 'INVALID_STATE', '该附件已确认，不能再次上传');
    }
    const mime = (contentTypeHeader ?? '').split(';')[0].trim().toLowerCase();
    if (mime !== row.mimeType) {
      throw new AppException(415, 'FILE_TYPE_NOT_ALLOWED', 'Content-Type 与申请时不一致');
    }
    if (body.length !== row.sizeBytes || body.length > MAX_IMAGE_BYTES) {
      throw Errors.validation([{ field: 'file', message: '上传的文件与申请的大小不一致' }]);
    }
    await this.storage.put(row.objectKey, body);
  }

  /** POST /uploads/:id/complete。HEAD：对象在、大小一致、文件头与声明的 MIME 一致，才改为 ready。 */
  async complete(user: User, id: string) {
    if (!isUuid(id)) throw Errors.notFound();
    const row = await this.prisma.attachment.findUnique({ where: { id } });
    if (!row || row.deletedAt || row.uploaderId !== user.id) throw Errors.notFound();
    if (row.status === 'ready' || row.status === 'attached') return this.toUploadResult(row);
    if (row.status !== 'pending') throw Errors.notFound();

    const buf = await this.storage.get(row.objectKey);
    if (!buf || buf.length !== row.sizeBytes) {
      throw Errors.validation([{ field: 'file', message: '上传未完成或文件与申请不一致' }]);
    }
    if (sniffImage(buf) !== row.mimeType) {
      await this.storage.remove(row.objectKey);
      throw new AppException(415, 'FILE_TYPE_NOT_ALLOWED', '文件内容与声明的类型不符');
    }
    const updated = await this.prisma.attachment.update({ where: { id }, data: { status: 'ready' } });
    return this.toUploadResult(updated);
  }

  private toUploadResult(row: Attachment) {
    const link = this.storage.sign(row.id, 'get');
    return {
      id: row.id,
      filename: row.originalName,
      contentType: row.mimeType,
      size: row.sizeBytes,
      status: row.status,
      url: link.url,
      expiresAt: link.expiresAt,
    };
  }

  /** GET /attachments/:id/url。非成员、不可见、未完成、已删一律 404。 */
  async signedRead(user: User, id: string) {
    if (!isUuid(id)) throw Errors.notFound();
    const row = await this.prisma.attachment.findUnique({ where: { id } });
    if (!row || row.deletedAt) throw Errors.notFound();
    await this.assertReadable(user, row);
    const link = this.storage.sign(row.id, 'get');
    return { url: link.url, expiresAt: link.expiresAt };
  }

  /** 签名 GET 取字节。令牌本身是能力；软删或对象已清则 404。 */
  async readObject(id: string, token: unknown): Promise<{ body: Buffer; contentType: string; filename: string }> {
    if (!this.storage.verify(id, token, 'get')) throw Errors.unauthorized('附件地址无效或已过期');
    if (!isUuid(id)) throw Errors.notFound();
    const row = await this.prisma.attachment.findUnique({ where: { id } });
    if (!row || row.deletedAt || row.status === 'pending' || row.status === 'aborted') throw Errors.notFound();
    const body = await this.storage.get(row.objectKey);
    if (!body) throw Errors.notFound();
    return { body, contentType: row.mimeType, filename: row.originalName };
  }

  private async assertReadable(user: User, row: Attachment): Promise<void> {
    if (row.status === 'pending' || row.status === 'aborted') throw Errors.notFound();
    if (user.role === 'admin') return;

    const role = await this.access.getCourseRole(user.id, row.courseId);
    if (!role) throw Errors.notFound();
    const isTeacher = role === 'owner' || role === 'teacher';

    // 还没挂到内容上的，只有上传者自己能预览，避免未发布的图片被同课其他人看到。
    if (!row.targetType || !row.targetId || row.status === 'ready') {
      if (row.uploaderId !== user.id) throw Errors.notFound();
      return;
    }

    const ok = await this.targetVisible(user.id, isTeacher, row);
    if (!ok) throw Errors.notFound();
  }

  private async targetVisible(userId: string, isTeacher: boolean, row: Attachment): Promise<boolean> {
    if (row.targetType === 'course') return row.targetId === row.courseId;
    if (row.targetType === 'question' && row.targetId) {
      const q = await this.prisma.question.findUnique({ where: { id: row.targetId } });
      return !!q && q.courseId === row.courseId && questionVisible(q, isTeacher, userId);
    }
    if (row.targetType === 'answer' && row.targetId) {
      const a = await this.prisma.answer.findUnique({ where: { id: row.targetId }, include: { question: true } });
      if (!a || a.question.courseId !== row.courseId) return false;
      return questionVisible(a.question, isTeacher, userId) && contentVisible(a, isTeacher, userId);
    }
    if (row.targetType === 'comment' && row.targetId) {
      const c = await this.prisma.comment.findUnique({ where: { id: row.targetId } });
      if (!c) return false;
      let questionId = c.questionId;
      let answerOk = true;
      if (c.answerId) {
        const a = await this.prisma.answer.findUnique({ where: { id: c.answerId } });
        if (!a) return false;
        questionId = a.questionId;
        answerOk = contentVisible(a, isTeacher, userId);
      }
      if (!questionId) return false;
      const q = await this.prisma.question.findUnique({ where: { id: questionId } });
      if (!q || q.courseId !== row.courseId) return false;
      return questionVisible(q, isTeacher, userId) && answerOk && contentVisible(c, isTeacher, userId);
    }
    return false;
  }

  /** DELETE /uploads/:id。上传者或本课老师；其他人：非成员 404，成员 403。 */
  async remove(user: User, id: string): Promise<void> {
    if (!isUuid(id)) throw Errors.notFound();
    const row = await this.prisma.attachment.findUnique({ where: { id } });
    if (!row || row.deletedAt) throw Errors.notFound();
    if (row.uploaderId !== user.id) {
      const role = await this.access.getCourseRole(user.id, row.courseId);
      if (!role) throw Errors.notFound();
      if (role === 'student') throw Errors.forbidden('只有上传者或本课老师可以删除附件');
    }
    await this.prisma.attachment.update({
      where: { id },
      data: { deletedAt: new Date(this.clock.now()) },
    });
    await this.storage.remove(row.objectKey);
  }

  /**
   * 把一批附件绑到某条内容上（问题 / 回答 / 追问 / 课程描述）。
   * 并集超过 9 张 → 400 VALIDATION_ERROR。
   * 不存在、已删、不是本人、不是本课、不是 ready、或已挂到别的内容 → 400 ATTACHMENT_INVALID，不区分原因。
   * 已挂在本条上的 attached 可以继续留用。本次不再引用的，解绑回 ready。
   */
  async bind(
    tx: Prisma.TransactionClient,
    args: { courseId: string; uploaderId: string; target: BindTarget; markdownIds: string[]; extraIds?: string[] },
  ): Promise<void> {
    const ids = [...new Set([...(args.markdownIds ?? []), ...(args.extraIds ?? [])])];
    const field = args.target.type === 'course' ? 'description' : 'attachmentIds';
    if (ids.length > MAX_IMAGES_PER_DOC) {
      throw Errors.validation([{ field, message: '单篇最多 9 张图片' }]);
    }
    if (ids.some((id) => !isUuid(id))) throw this.invalid();

    if (ids.length > 0) {
      await tx.$queryRaw`SELECT id FROM attachments WHERE id = ANY(${ids}::uuid[]) FOR UPDATE`;
      const rows = await tx.attachment.findMany({ where: { id: { in: ids } } });
      if (rows.length !== ids.length) throw this.invalid();
      for (const row of rows) {
        const onThis =
          row.status === 'attached' && row.targetType === args.target.type && row.targetId === args.target.id;
        const reusable = row.status === 'ready' || onThis;
        if (row.deletedAt || row.uploaderId !== args.uploaderId || row.courseId !== args.courseId || !reusable) {
          throw this.invalid();
        }
      }
    }

    await tx.attachment.updateMany({
      where: {
        targetType: args.target.type,
        targetId: args.target.id,
        deletedAt: null,
        ...(ids.length ? { id: { notIn: ids } } : {}),
      },
      data: { status: 'ready', targetType: null, targetId: null },
    });
    if (ids.length > 0) {
      await tx.attachment.updateMany({
        where: { id: { in: ids } },
        data: { status: 'attached', targetType: args.target.type, targetId: args.target.id },
      });
    }
  }

  /** 详情 / 带正文的列表：按挂载目标取出签名后的附件。 */
  async forTargets(db: Db, items: BindTarget[]): Promise<Map<string, AttachmentPublic[]>> {
    const map = new Map<string, AttachmentPublic[]>();
    if (items.length === 0) return map;
    const rows = await db.attachment.findMany({
      where: {
        deletedAt: null,
        status: 'attached',
        OR: items.map((i) => ({ targetType: i.type, targetId: i.id })),
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    for (const row of rows) {
      if (!row.targetType || !row.targetId) continue;
      const key = `${row.targetType}:${row.targetId}`;
      const link = this.storage.sign(row.id, 'get');
      const list = map.get(key) ?? [];
      list.push({
        id: row.id,
        filename: row.originalName,
        contentType: row.mimeType,
        size: row.sizeBytes,
        url: link.url,
        urlExpiresAt: link.expiresAt,
      });
      map.set(key, list);
    }
    return map;
  }

  /** 资料头像：库存 attachment://<id>，读出时换成短时签名 URL。无效则 null。 */
  async avatarUrlFor(stored: string | null): Promise<string | null> {
    if (!stored) return null;
    const m = /^attachment:\/\/([0-9a-f-]{36})$/i.exec(stored);
    if (!m) return stored;
    const row = await this.prisma.attachment.findFirst({
      where: { id: m[1], deletedAt: null, status: { in: ['ready', 'attached'] } },
      select: { id: true },
    });
    if (!row) return null;
    return this.storage.sign(row.id, 'get').url;
  }

  /** PATCH /users/me 设置头像。必须是本人未删除、已完成上传的附件。null 表示清除。 */
  async assertAvatar(userId: string, attachmentId: string): Promise<string> {
    if (!isUuid(attachmentId)) throw this.invalid();
    const row = await this.prisma.attachment.findUnique({ where: { id: attachmentId } });
    if (!row || row.deletedAt || row.uploaderId !== userId) throw this.invalid();
    if (row.status !== 'ready' && row.status !== 'attached') throw this.invalid();
    return `attachment://${row.id}`;
  }
}
