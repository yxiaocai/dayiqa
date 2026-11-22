import { Module } from '@nestjs/common';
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

@Module({
  controllers: [QuestionsController, AnswersController, CommentsController, AdminQaController],
  providers: [QaCore, QaViews, QaNotifier, QuestionsService, AnswersService, CommentsService],
})
export class QaModule {}
