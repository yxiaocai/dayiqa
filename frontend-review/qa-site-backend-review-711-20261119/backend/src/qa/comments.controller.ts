import { Body, Controller, Delete, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { AuthContext, CurrentAuth } from '../auth/decorators/auth.decorators';
import { CommentsService } from './comments.service';
import { UpdateCommentDto } from './dto/qa.dto';

/** 追问接口（api.md 第 8、8.1 节） */
@Controller('comments')
export class CommentsController {
  constructor(private readonly comments: CommentsService) {}

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateCommentDto, @CurrentAuth() auth: AuthContext) {
    return this.comments.update(auth.user, id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id') id: string, @CurrentAuth() auth: AuthContext) {
    await this.comments.remove(auth.user, id);
  }

  @Post(':id/hide')
  @HttpCode(200)
  hide(@Param('id') id: string, @CurrentAuth() auth: AuthContext) {
    return this.comments.changeState(auth.user, id, 'hide');
  }

  @Post(':id/unhide')
  @HttpCode(200)
  unhide(@Param('id') id: string, @CurrentAuth() auth: AuthContext) {
    return this.comments.changeState(auth.user, id, 'unhide');
  }

  @Post(':id/restore')
  @HttpCode(200)
  restore(@Param('id') id: string, @CurrentAuth() auth: AuthContext) {
    return this.comments.changeState(auth.user, id, 'restore');
  }
}
