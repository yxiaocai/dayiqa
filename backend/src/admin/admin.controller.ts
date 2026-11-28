import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { AuthContext, CurrentAuth, Roles } from '../auth/decorators/auth.decorators';
import { AdminService } from './admin.service';
import { AdminStatsQuery, CreateAccountDto, ListUsersQuery } from './dto/admin.dto';

/** 管理后台：仅全局 admin；学生 / 老师访问返回 404（不暴露入口），未登录 401 */
@Roles(['admin'])
@Controller('admin')
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Post('teachers')
  @HttpCode(201)
  createTeacher(@Body() dto: CreateAccountDto, @CurrentAuth() auth: AuthContext) {
    return this.admin.createAccount('teacher', dto, auth.user.id);
  }

  @Post('admins')
  @HttpCode(201)
  createAdmin(@Body() dto: CreateAccountDto, @CurrentAuth() auth: AuthContext) {
    return this.admin.createAccount('admin', dto, auth.user.id);
  }

  @Get('users')
  listUsers(@Query() q: ListUsersQuery) {
    return this.admin.listUsers(q);
  }

  @Get('stats')
  stats(@Query() q: AdminStatsQuery) {
    return this.admin.stats(q);
  }

  @Post('users/:id/reset-password')
  @HttpCode(200)
  resetPassword(@Param('id') id: string, @CurrentAuth() auth: AuthContext) {
    return this.admin.resetPassword(id, auth.user.id);
  }
}
