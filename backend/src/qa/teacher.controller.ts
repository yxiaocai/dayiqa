import { Controller, Get, Query } from '@nestjs/common';
import { AuthContext, CurrentAuth } from '../auth/decorators/auth.decorators';
import { Errors } from '../common/errors/app-exception';
import { TeacherQueueQuery } from './dto/qa.dto';
import { QuestionsService } from './questions.service';

/** 前台教师入口（api.md 第 15 节）。管理员一律 403，不借这个入口看课。 */
@Controller()
export class TeacherController {
  constructor(private readonly questions: QuestionsService) {}

  @Get('teacher/queue')
  queue(@Query() q: TeacherQueueQuery, @CurrentAuth() auth: AuthContext) {
    return this.questions.teacherQueue(auth.user, q);
  }

  /** 课程统计不在 MVP。老师 501；其他人 403。 */
  @Get('teacher/stats')
  stats(@CurrentAuth() auth: AuthContext) {
    if (auth.user.role !== 'teacher') throw Errors.forbidden('只有任课老师可以查看课程统计');
    throw Errors.notImplemented('课程统计不在当前版本开放');
  }
}
