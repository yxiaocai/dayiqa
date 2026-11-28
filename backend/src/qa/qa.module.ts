import { Module } from '@nestjs/common';
import { UploadsModule } from '../uploads/uploads.module';
import { AdminQaController } from './admin-qa.controller';
import { AnswersController } from './answers.controller';
import { AnswersService } from './answers.service';
import { CommentsController } from './comments.controller';
import { CommentsService } from './comments.service';
import { QaCore } from './qa-core';
import { QaNotifier } from './qa-notifier';
import { QaViews } from './qa-views.service';
import { QuestionsController } from './questions.controller';
import { QuestionsService } from './questions.service';
import { TeacherController } from './teacher.controller';

@Module({
  imports: [UploadsModule],
  controllers: [QuestionsController, AnswersController, CommentsController, AdminQaController, TeacherController],
  providers: [QaCore, QaViews, QaNotifier, QuestionsService, AnswersService, CommentsService],
})
export class QaModule {}
