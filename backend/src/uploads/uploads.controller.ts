import { Body, Controller, Delete, Get, HttpCode, Param, Post } from '@nestjs/common';
import { AuthContext, CurrentAuth } from '../auth/decorators/auth.decorators';
import { AttachmentsService } from './attachments.service';
import { PresignDto } from './dto/upload.dto';

/** 上传与附件（api.md 第 13 节）。对象字节走签名 URL，不经过这里。 */
@Controller()
export class UploadsController {
  constructor(private readonly attachments: AttachmentsService) {}

  @Post('uploads/presign')
  @HttpCode(201)
  presign(@Body() dto: PresignDto, @CurrentAuth() auth: AuthContext) {
    return this.attachments.presign(auth.user, dto);
  }

  @Post('uploads/:attachmentId/complete')
  @HttpCode(200)
  complete(@Param('attachmentId') id: string, @CurrentAuth() auth: AuthContext) {
    return this.attachments.complete(auth.user, id);
  }

  @Delete('uploads/:attachmentId')
  @HttpCode(204)
  async remove(@Param('attachmentId') id: string, @CurrentAuth() auth: AuthContext) {
    await this.attachments.remove(auth.user, id);
  }

  @Get('attachments/:id/url')
  url(@Param('id') id: string, @CurrentAuth() auth: AuthContext) {
    return this.attachments.signedRead(auth.user, id);
  }
}
