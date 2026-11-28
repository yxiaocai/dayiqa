import { Module } from '@nestjs/common';
import { UploadsModule } from '../uploads/uploads.module';
import { AdminCoursesController } from './admin-courses.controller';
import { CourseOwnerOnlyGuard } from './course-owner.guard';
import { ClassesController, CoursesController } from './courses.controller';
import { CoursesService } from './courses.service';
import { MembersService } from './members.service';

@Module({
  imports: [UploadsModule],
  controllers: [CoursesController, ClassesController, AdminCoursesController],
  providers: [CoursesService, MembersService, CourseOwnerOnlyGuard],
})
export class CoursesModule {}
