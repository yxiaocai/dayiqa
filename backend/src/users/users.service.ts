import { Injectable } from '@nestjs/common';
import type { Prisma, User } from '@prisma/client';
import { Errors } from '../common/errors/app-exception';
import { isUuid } from '../common/utils/misc';
import { toUserView } from '../auth/user-view';
import { AttachmentsService } from '../uploads/attachments.service';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateMeDto } from './dto/user.dto';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly attachments: AttachmentsService,
  ) {}

  async present(user: User) {
    const view = toUserView(user);
    return { ...view, avatarUrl: await this.attachments.avatarUrlFor(view.avatarUrl) };
  }

  async updateMe(user: User, dto: UpdateMeDto) {
    if (dto.displayName === undefined && dto.bio === undefined && dto.avatarAttachmentId === undefined) {
      throw Errors.validation([{ field: 'displayName', message: '没有可修改的字段' }]);
    }
    const data: Prisma.UserUpdateInput = {};
    if (dto.displayName !== undefined) data.displayName = dto.displayName;
    if (dto.bio !== undefined) data.bio = dto.bio ? dto.bio : null;
    if (dto.avatarAttachmentId !== undefined) {
      data.avatarUrl = dto.avatarAttachmentId === null
        ? null
        : await this.attachments.assertAvatar(user.id, dto.avatarAttachmentId);
    }
    const updated = await this.prisma.user.update({ where: { id: user.id }, data });
    return this.present(updated);
  }

  /** GET /users/:id。只有公开字段，无邮箱。注销或不存在 404。 */
  async publicProfile(id: string) {
    if (!isUuid(id)) throw Errors.notFound();
    const u = await this.prisma.user.findFirst({ where: { id, deletedAt: null } });
    if (!u) throw Errors.notFound();
    return {
      id: u.id,
      displayName: u.displayName,
      avatarUrl: await this.attachments.avatarUrlFor(u.avatarUrl),
      role: u.role,
      bio: u.bio,
    };
  }
}
