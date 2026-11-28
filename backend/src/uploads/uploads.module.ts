import { Module } from '@nestjs/common';
import { AttachmentsService } from './attachments.service';
import { ObjectStorage } from './object-storage';
import { UploadsController } from './uploads.controller';

@Module({
  controllers: [UploadsController],
  providers: [ObjectStorage, AttachmentsService],
  exports: [ObjectStorage, AttachmentsService],
})
export class UploadsModule {}
