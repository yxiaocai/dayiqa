import { Controller, Delete, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { AuthContext, CurrentAuth } from '../auth/decorators/auth.decorators';
import { NotificationsQuery } from '../qa/dto/qa.dto';
import { NotificationsService } from './notifications.service';

/** api.md 第 12 节。权限：登录，只能操作自己的通知（别人的 / 不存在的一律 404） */
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly svc: NotificationsService) {}

  @Get()
  list(@Query() q: NotificationsQuery, @CurrentAuth() auth: AuthContext) {
    return this.svc.list(auth.user, q);
  }

  @Get('unread-count')
  unreadCount(@CurrentAuth() auth: AuthContext) {
    return this.svc.unreadCount(auth.user);
  }

  @Post('read-all')
  @HttpCode(200)
  readAll(@CurrentAuth() auth: AuthContext) {
    return this.svc.readAll(auth.user);
  }

  @Post(':id/read')
  @HttpCode(200)
  read(@Param('id') id: string, @CurrentAuth() auth: AuthContext) {
    return this.svc.markRead(auth.user, id);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id') id: string, @CurrentAuth() auth: AuthContext) {
    await this.svc.remove(auth.user, id);
  }
}
