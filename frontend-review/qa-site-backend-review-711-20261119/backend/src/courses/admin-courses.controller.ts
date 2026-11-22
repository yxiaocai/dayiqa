import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { AuthContext, CurrentAuth, Roles } from '../auth/decorators/auth.decorators';
import { CoursesService } from './courses.service';
import { MembersService } from './members.service';
import {
  AddTeacherDto, AdminCreateCourseDto, AdminListCoursesQuery, TransferOwnerDto, UpdateCourseDto,
} from './dto/course.dto';

/**
 * 管理后台课程接口（api.md 第 16 节）。仅全局 admin；
 * 未登录 401，已登录的老师 / 学生（即使是该课负责人）一律 404，课程数据不变。
 */
@Roles(['admin'])
@Controller('admin/courses')
export class AdminCoursesController {
  constructor(
    private readonly courses: CoursesService,
    private readonly members: MembersService,
  ) {}

  @Get()
  list(@Query() q: AdminListCoursesQuery) {
    return this.courses.adminList(q);
  }

  @Post()
  @HttpCode(201)
  create(@Body() dto: AdminCreateCourseDto, @CurrentAuth() auth: AuthContext) {
    return this.courses.createByAdmin(auth.user, dto);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateCourseDto, @CurrentAuth() auth: AuthContext) {
    return this.courses.update(id, dto, { kind: 'admin', user: auth.user });
  }

  /** api.md 5.2「DELETE /courses/:id：仅负责人（软删）或管理后台」的后台入口 */
  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id') id: string) {
    await this.courses.softDelete(id);
  }

  @Post(':id/owner/transfer')
  @HttpCode(200)
  async transfer(@Param('id') id: string, @Body() dto: TransferOwnerDto) {
    await this.members.transferOwner(id, dto.userId, null);
    return this.courses.detailView(id, null, true);
  }

  @Post(':id/teachers')
  @HttpCode(201)
  addTeacher(@Param('id') id: string, @Body() dto: AddTeacherDto) {
    return this.members.addTeacher(id, dto);
  }

  /** api.md 5.6「DELETE /courses/:id/teachers/:userId：仅负责人或管理后台」的后台入口 */
  @Delete(':id/teachers/:userId')
  @HttpCode(204)
  async removeTeacher(@Param('id') id: string, @Param('userId') userId: string) {
    await this.members.removeTeacher(id, userId);
  }
}
