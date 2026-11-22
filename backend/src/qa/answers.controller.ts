import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { AuthContext, CurrentAuth } from '../auth/decorators/auth.decorators';
import { AnswersService } from './answers.service';
import { CommentsService } from './comments.service';
import { CreateCommentDto, IncludeDeletedQuery, UpdateAnswerDto } from './dto/qa.dto';

/** 回答接口（api.md 第 7、9 节），回答下的追问见第 8 节 */
@Controller('answers')
export class AnswersController {
  constructor(private readonly answers: AnswersService, private readonly comments: CommentsService) {}

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateAnswerDto, @CurrentAuth() auth: AuthContext) {
    return this.answers.update(auth.user, id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id') id: string, @CurrentAuth() auth: AuthContext) {
    await this.answers.remove(auth.user, id);
  }

  @Put(':id/official')
  @HttpCode(200)
  official(@Param('id') id: string, @CurrentAuth() auth: AuthContext) {
    return this.answers.setOfficial(auth.user, id, true);
  }

  @Delete(':id/official')
  @HttpCode(200)
  unofficial(@Param('id') id: string, @CurrentAuth() auth: AuthContext) {
    return this.answers.setOfficial(auth.user, id, false);
  }

  @Post(':id/hide')
  @HttpCode(200)
  hide(@Param('id') id: string, @CurrentAuth() auth: AuthContext) {
    return this.answers.changeState(auth.user, id, 'hide');
  }

  @Post(':id/unhide')
  @HttpCode(200)
  unhide(@Param('id') id: string, @CurrentAuth() auth: AuthContext) {
    return this.answers.changeState(auth.user, id, 'unhide');
  }

  @Post(':id/restore')
  @HttpCode(200)
  restore(@Param('id') id: string, @CurrentAuth() auth: AuthContext) {
    return this.answers.changeState(auth.user, id, 'restore');
  }

  @Put(':id/vote')
  @HttpCode(200)
  vote(@Param('id') id: string, @CurrentAuth() auth: AuthContext) {
    return this.answers.setVote(auth.user, id, true);
  }

  @Delete(':id/vote')
  @HttpCode(200)
  unvote(@Param('id') id: string, @CurrentAuth() auth: AuthContext) {
    return this.answers.setVote(auth.user, id, false);
  }

  @Get(':answerId/comments')
  listComments(@Param('answerId') answerId: string, @Query() q: IncludeDeletedQuery, @CurrentAuth() auth: AuthContext) {
    return this.comments.listForAnswer(auth.user, answerId, q);
  }

  @Post(':answerId/comments')
  @HttpCode(201)
  createComment(@Param('answerId') answerId: string, @Body() dto: CreateCommentDto, @CurrentAuth() auth: AuthContext) {
    return this.comments.create(auth.user, { answerId }, dto);
  }
}
