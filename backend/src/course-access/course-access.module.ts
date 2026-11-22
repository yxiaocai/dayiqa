import { Global, Module } from '@nestjs/common';
import { CourseAccessService } from './course-access.service';
import { CourseRolesGuard } from './course-roles.guard';

@Global()
@Module({
  providers: [CourseAccessService, CourseRolesGuard],
  exports: [CourseAccessService, CourseRolesGuard],
})
export class CourseAccessModule {}
