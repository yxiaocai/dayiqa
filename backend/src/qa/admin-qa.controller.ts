import { Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { AuthContext, CurrentAuth, Roles } from '../auth/decorators/auth.decorators';
import { AnswersService } from './answers.service';
import { CommentsService } from './comments.service';
import { AdminListQuestionsQuery, AdminSearchQuery, TeacherQueueQuery } from './dto/qa.dto';
import { QuestionsService } from './questions.service';

/** 管理后台问答接口（api.md 第 16 节）。仅全局 admin：未登录 401，其他已登录用户 404 */
@Roles(['admin'])
@Controller('admin')
export class AdminQaController {
  constructor(
    private readonly questions: QuestionsService,
    private readonly answers: AnswersService,
    private readonly comments: CommentsService,
  ) {}

  @Get('questions')
  list(@Query() q: AdminListQuestionsQuery, @CurrentAuth() auth: AuthContext) {
    return this.questions.adminList(auth.user, q);
  }

  @Get('search')
  search(@Query() q: AdminSearchQuery, @CurrentAuth() auth: AuthContext) {
    return this.questions.adminSearch(auth.user, q);
  }

  @Get('question-queue')
  queue(@Query() q: TeacherQueueQuery, @CurrentAuth() auth: AuthContext) {
    return this.questions.adminQueue(auth.user, q);
  }

  @Post('questions/:id/restore')
  @HttpCode(200)
  restoreQuestion(@Param('id') id: string, @CurrentAuth() auth: AuthContext) {
    return this.questions.adminRestore(auth.user, id);
  }

  @Post('answers/:id/restore')
  @HttpCode(200)
  restoreAnswer(@Param('id') id: string, @CurrentAuth() auth: AuthContext) {
    return this.answers.adminRestore(auth.user, id);
  }

  @Post('comments/:id/restore')
  @HttpCode(200)
  restoreComment(@Param('id') id: string, @CurrentAuth() auth: AuthContext) {
    return this.comments.adminRestore(auth.user, id);
  }
}
