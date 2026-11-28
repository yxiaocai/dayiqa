import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { AdminModule } from './admin/admin.module';
import { AuthModule } from './auth/auth.module';
import { ClockModule } from './common/clock/clock';
import { RequestLoggerMiddleware } from './common/logging/request-logger.middleware';
import { AppConfigModule } from './config/config.module';
import { CoursesModule } from './courses/courses.module';
import { CourseAccessModule } from './course-access/course-access.module';
import { NotificationsModule } from './notifications/notifications.module';
import { PrismaModule } from './prisma/prisma.module';
import { QaModule } from './qa/qa.module';
import { RateLimitModule } from './rate-limit/rate-limit.module';
import { UploadsModule } from './uploads/uploads.module';
import { UsersModule } from './users/users.module';

@Module({
  imports: [
    AppConfigModule,
    ClockModule,
    PrismaModule,
    RateLimitModule,
    AuthModule,
    CourseAccessModule,
    UsersModule,
    AdminModule,
    CoursesModule,
    QaModule,
    NotificationsModule,
    UploadsModule,
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(RequestLoggerMiddleware).forRoutes('*path');
  }
}
