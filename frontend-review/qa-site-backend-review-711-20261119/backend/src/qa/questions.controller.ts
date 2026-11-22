import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { AuthContext, CurrentAuth } from '../auth/decorators/auth.decorators';
import { AnswersService } from './answers.service';
import { CommentsService } from './comments.service';
import {
  AcceptAnswerDto, CreateAnswerDto, CreateCommentDto, CreateQuestionDto, FeedQuery, IncludeDeletedQuery,
  ListAnswersQuery, ListCourseQuestionsQuery, PageQuery, SearchQuery, UpdateQuestionDto,
} from './dto/qa.dto';
import { QuestionsService } from './questions.service';

/**
 * 问题相关前台接口（api.md 第 6、7、8、9、10、14 节）。
 * 约定：未登录 401（全局守卫）；非课内成员 / 内容对调用者不可见 404（管理员在前台永远是非成员）；
 * 课内角色不足 403；归档课程写操作 409 INVALID_STATE。
 */
@Controller()
export class QuestionsController {
  constructor(
    private readonly questions: QuestionsService,
    private readonly answers: AnswersService,
    private readonly comments: CommentsService,
  ) {}

  // ---------------------------------------------------------------- 6 问题
  @Get('questions')
  feed(@Query() q: FeedQuery, @CurrentAuth() auth: AuthContext) {
    return this.questions.feed(auth.user, q);
  }

  @Get('courses/:courseId/questions')
  listCourse(@Param('courseId') courseId: string, @Query() q: ListCourseQuestionsQuery, @CurrentAuth() auth: AuthContext) {
    return this.questions.listCourse(auth.user, courseId, q);
  }

  @Post('courses/:courseId/questions')
  @HttpCode(201)
  create(@Param('courseId') courseId: string, @Body() dto: CreateQuestionDto, @CurrentAuth() auth: AuthContext) {
    return this.questions.create(auth.user, courseId, dto);
  }

  @Get('questions/:id')
  get(@Param('id') id: string, @CurrentAuth() auth: AuthContext) {
    return this.questions.get(auth.user, id);
  }

  @Patch('questions/:id')
  update(@Param('id') id: string, @Body() dto: UpdateQuestionDto, @CurrentAuth() auth: AuthContext) {
    return this.questions.update(auth.user, id, dto);
  }

  @Delete('questions/:id')
  @HttpCode(204)
  async remove(@Param('id') id: string, @CurrentAuth() auth: AuthContext) {
    await this.questions.remove(auth.user, id);
  }

  // ---------------------------------------------------------------- 6.4 置顶 / 隐藏 / 恢复
  @Post('questions/:id/pin')
  @HttpCode(200)
  pin(@Param('id') id: string, @CurrentAuth() auth: AuthContext) {
    return this.questions.pin(auth.user, id, true);
  }

  @Delete('questions/:id/pin')
  @HttpCode(200)
  unpin(@Param('id') id: string, @CurrentAuth() auth: AuthContext) {
    return this.questions.pin(auth.user, id, false);
  }

  @Post('questions/:id/hide')
  @HttpCode(200)
  hide(@Param('id') id: string, @CurrentAuth() auth: AuthContext) {
    return this.questions.changeState(auth.user, id, 'hide');
  }

  @Post('questions/:id/unhide')
  @HttpCode(200)
  unhide(@Param('id') id: string, @CurrentAuth() auth: AuthContext) {
    return this.questions.changeState(auth.user, id, 'unhide');
  }

  @Post('questions/:id/restore')
  @HttpCode(200)
  restore(@Param('id') id: string, @CurrentAuth() auth: AuthContext) {
    return this.questions.changeState(auth.user, id, 'restore');
  }

  // ---------------------------------------------------------------- 9 点赞
  @Put('questions/:id/vote')
  @HttpCode(200)
  vote(@Param('id') id: string, @CurrentAuth() auth: AuthContext) {
    return this.questions.setVote(auth.user, id, true);
  }

  @Delete('questions/:id/vote')
  @HttpCode(200)
  unvote(@Param('id') id: string, @CurrentAuth() auth: AuthContext) {
    return this.questions.setVote(auth.user, id, false);
  }

  // ---------------------------------------------------------------- 10 采纳
  @Post('questions/:questionId/accepted-answer')
  @HttpCode(200)
  accept(@Param('questionId') questionId: string, @Body() dto: AcceptAnswerDto, @CurrentAuth() auth: AuthContext) {
    return this.questions.accept(auth.user, questionId, dto.answerId);
  }

  @Delete('questions/:questionId/accepted-answer')
  @HttpCode(200)
  unaccept(@Param('questionId') questionId: string, @CurrentAuth() auth: AuthContext) {
    return this.questions.unaccept(auth.user, questionId);
  }

  // ---------------------------------------------------------------- 7 回答 / 8 追问（挂在问题下）
  @Get('questions/:questionId/answers')
  listAnswers(@Param('questionId') questionId: string, @Query() q: ListAnswersQuery, @CurrentAuth() auth: AuthContext) {
    return this.answers.list(auth.user, questionId, q);
  }

  @Post('questions/:questionId/answers')
  @HttpCode(201)
  createAnswer(@Param('questionId') questionId: string, @Body() dto: CreateAnswerDto, @CurrentAuth() auth: AuthContext) {
    return this.answers.create(auth.user, questionId, dto);
  }

  @Get('questions/:questionId/comments')
  listComments(@Param('questionId') questionId: string, @Query() q: IncludeDeletedQuery, @CurrentAuth() auth: AuthContext) {
    return this.comments.listForQuestion(auth.user, questionId, q);
  }

  @Post('questions/:questionId/comments')
  @HttpCode(201)
  createComment(@Param('questionId') questionId: string, @Body() dto: CreateCommentDto, @CurrentAuth() auth: AuthContext) {
    return this.comments.create(auth.user, { questionId }, dto);
  }

  // ---------------------------------------------------------------- 4.3 我的内容 / 14 搜索
  @Get('users/me/questions')
  myQuestions(@Query() q: PageQuery, @CurrentAuth() auth: AuthContext) {
    return this.questions.myQuestions(auth.user, q);
  }

  @Get('users/me/answers')
  myAnswers(@Query() q: PageQuery, @CurrentAuth() auth: AuthContext) {
    return this.questions.myAnswers(auth.user, q);
  }

  @Get('search')
  search(@Query() q: SearchQuery, @CurrentAuth() auth: AuthContext) {
    return this.questions.search(auth.user, q);
  }
}
