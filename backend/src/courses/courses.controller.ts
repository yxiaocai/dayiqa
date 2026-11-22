import {
  Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query, Req, UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { AuthContext, CurrentAuth, Roles } from '../auth/decorators/auth.decorators';
import { CourseRoles, CourseRolesGuard } from '../course-access/course-roles.guard';
import type { CourseRoleName } from '../course-access/course-access.service';
import { CourseOwnerOnlyGuard } from './course-owner.guard';
import { CoursesService } from './courses.service';
import { MembersService } from './members.service';
import {
  AddTeacherDto, ClassNameDto, CreateCourseDto, JoinCourseDto, ListCoursesQuery, ListMembersQuery,
  ResetInviteCodeDto, TransferOwnerDto, UpdateCourseDto, UpdateMemberDto,
} from './dto/course.dto';

/**
 * 前台课程接口（api.md 第 5 节）。
 * 约定：未登录 401（全局 Guard）；已登录但非本课成员 / 角色不足 404；
 * 仅负责人的操作，共同授课老师 403；管理员在前台永远不是课内成员（一律按非成员 404）。
 */
@Controller('courses')
export class CoursesController {
  constructor(
    private readonly courses: CoursesService,
    private readonly members: MembersService,
  ) {}

  // ---------------------------------------------------------------- 5.1 / 5.2

  @Get()
  list(@Query() q: ListCoursesQuery, @CurrentAuth() auth: AuthContext) {
    return this.courses.listMine(auth.user, q);
  }

  /** 仅全局 teacher；管理员 / 学生 403 FORBIDDEN，不创建课程 */
  @Roles(['teacher'], { deniedStatus: 403 })
  @Post()
  @HttpCode(201)
  create(@Body() dto: CreateCourseDto, @CurrentAuth() auth: AuthContext) {
    return this.courses.createByTeacher(auth.user, dto);
  }

  /** 仅全局 student；老师 / 管理员 403 FORBIDDEN。注意要写在 :id 路由之前的语义位置（路径无冲突） */
  @Roles(['student'], { deniedStatus: 403 })
  @Post('join')
  @HttpCode(201)
  join(@Body() dto: JoinCourseDto, @CurrentAuth() auth: AuthContext, @Req() req: Request) {
    return this.courses.join(auth.user, req.ip ?? 'unknown', dto);
  }

  @Get(':id')
  get(@Param('id') id: string, @CurrentAuth() auth: AuthContext) {
    return this.courses.getForMember(auth.user, id);
  }

  @UseGuards(CourseRolesGuard, CourseOwnerOnlyGuard)
  @CourseRoles('owner', 'teacher')
  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateCourseDto, @CurrentAuth() auth: AuthContext) {
    return this.courses.update(id, dto, { kind: 'user', user: auth.user });
  }

  @UseGuards(CourseRolesGuard, CourseOwnerOnlyGuard)
  @CourseRoles('owner', 'teacher')
  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id') id: string) {
    await this.courses.softDelete(id);
  }

  // ---------------------------------------------------------------- 5.3 邀请码

  @UseGuards(CourseRolesGuard)
  @CourseRoles('owner', 'teacher')
  @Get(':id/invite-code')
  inviteCode(@Param('id') id: string) {
    return this.courses.getInviteCode(id);
  }

  @UseGuards(CourseRolesGuard)
  @CourseRoles('owner', 'teacher')
  @Post(':id/invite-code/reset')
  @HttpCode(200)
  resetInviteCode(@Param('id') id: string, @Body() dto: ResetInviteCodeDto) {
    return this.courses.resetInviteCode(id, dto);
  }

  // ---------------------------------------------------------------- 5.4 班级

  @Get(':id/classes')
  listClasses(@Param('id') id: string, @CurrentAuth() auth: AuthContext) {
    return this.members.listClasses(auth.user, id);
  }

  @UseGuards(CourseRolesGuard)
  @CourseRoles('owner', 'teacher')
  @Post(':id/classes')
  @HttpCode(201)
  createClass(@Param('id') id: string, @Body() dto: ClassNameDto) {
    return this.members.createClass(id, dto.name);
  }

  // ---------------------------------------------------------------- 5.5 成员

  @Get(':id/members')
  listMembers(@Param('id') id: string, @Query() q: ListMembersQuery, @CurrentAuth() auth: AuthContext) {
    return this.members.list(auth.user, id, q);
  }

  /** 老师移除学生，或学生自己退出（以及共同授课老师退出任教） */
  @UseGuards(CourseRolesGuard)
  @CourseRoles('owner', 'teacher', 'student')
  @Delete(':id/members/:userId')
  @HttpCode(204)
  async removeMember(
    @Param('id') id: string,
    @Param('userId') userId: string,
    @CurrentAuth() auth: AuthContext,
    @Req() req: Request & { courseRole?: CourseRoleName },
  ) {
    await this.members.removeMember(auth.user, id, userId, req.courseRole as CourseRoleName);
  }

  @UseGuards(CourseRolesGuard)
  @CourseRoles('owner', 'teacher')
  @Post(':id/members/:userId/restore')
  @HttpCode(200)
  restore(@Param('id') id: string, @Param('userId') userId: string) {
    return this.members.restore(id, userId);
  }

  @UseGuards(CourseRolesGuard)
  @CourseRoles('owner', 'teacher')
  @Patch(':id/members/:userId')
  changeClass(@Param('id') id: string, @Param('userId') userId: string, @Body() dto: UpdateMemberDto) {
    return this.members.changeClass(id, userId, dto);
  }

  // ---------------------------------------------------------------- 5.6 老师与负责人

  @UseGuards(CourseRolesGuard, CourseOwnerOnlyGuard)
  @CourseRoles('owner', 'teacher')
  @Post(':id/teachers')
  @HttpCode(201)
  addTeacher(@Param('id') id: string, @Body() dto: AddTeacherDto) {
    return this.members.addTeacher(id, dto);
  }

  @UseGuards(CourseRolesGuard, CourseOwnerOnlyGuard)
  @CourseRoles('owner', 'teacher')
  @Delete(':id/teachers/:userId')
  @HttpCode(204)
  async removeTeacher(@Param('id') id: string, @Param('userId') userId: string) {
    await this.members.removeTeacher(id, userId);
  }

  @UseGuards(CourseRolesGuard, CourseOwnerOnlyGuard)
  @CourseRoles('owner', 'teacher')
  @Post(':id/owner/transfer')
  @HttpCode(200)
  async transfer(@Param('id') id: string, @Body() dto: TransferOwnerDto, @CurrentAuth() auth: AuthContext) {
    await this.members.transferOwner(id, dto.userId, auth.user.id);
    return this.courses.getForMember(auth.user, id);
  }
}

/** 班级的单项接口：路径是 /classes/:id，所属课程由班级解析 */
@Controller('classes')
export class ClassesController {
  constructor(private readonly members: MembersService) {}

  @Patch(':id')
  rename(@Param('id') id: string, @Body() dto: ClassNameDto, @CurrentAuth() auth: AuthContext) {
    return this.members.renameClass(auth.user, id, dto.name);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id') id: string, @CurrentAuth() auth: AuthContext) {
    await this.members.deleteClass(auth.user, id);
  }
}
