import { Transform, Type } from 'class-transformer';
import {
  IsDefined, IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min, ValidateIf,
} from 'class-validator';
import { CodePointLength } from '../../common/utils/validation';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const toBoolStr = ({ value }: { value: unknown }) =>
  value === 'true' ? true : value === 'false' ? false : value;

export const COURSE_STATUSES = ['draft', 'active', 'archived'] as const;
export type CourseStatusName = (typeof COURSE_STATUSES)[number];

/** POST /courses（课程名称 2–60 字，不能仅空格；去首尾空白后计码点） */
export class CreateCourseDto {
  @Transform(trim)
  @IsString({ message: '课程名称必须为字符串' })
  @CodePointLength(2, 60, { message: '课程名称长度须为 2–60 字' })
  name: string;

  @IsOptional()
  @IsString({ message: '课程简介必须为字符串' })
  @MaxLength(10000, { message: '课程简介最多 10000 字' })
  description?: string | null;

  @IsOptional()
  @Transform(trim)
  @IsString({ message: '学期必须为字符串' })
  @MaxLength(32, { message: '学期最多 32 字' })
  term?: string | null;
}

/** POST /admin/courses：必须带 ownerId（缺省 400 VALIDATION_ERROR） */
export class AdminCreateCourseDto extends CreateCourseDto {
  @IsDefined({ message: '必须指定 ownerId（课程负责人，须为全局老师）' })
  @IsUUID(undefined, { message: 'ownerId 必须是用户 id' })
  ownerId: string;
}

/** PATCH /courses/:id、PATCH /admin/courses/:id 共用；至少给一个字段由 service 判断 */
export class UpdateCourseDto {
  @ValidateIf((o: UpdateCourseDto) => o.name !== undefined)
  @Transform(trim)
  @IsString({ message: '课程名称必须为字符串' })
  @CodePointLength(2, 60, { message: '课程名称长度须为 2–60 字' })
  name?: string;

  @IsOptional()
  @IsString({ message: '课程简介必须为字符串' })
  @MaxLength(10000, { message: '课程简介最多 10000 字' })
  description?: string | null;

  @IsOptional()
  @Transform(trim)
  @IsString({ message: '学期必须为字符串' })
  @MaxLength(32, { message: '学期最多 32 字' })
  term?: string | null;

  @ValidateIf((o: UpdateCourseDto) => o.status !== undefined)
  @IsIn(COURSE_STATUSES as unknown as string[], { message: 'status 只能是 draft / active / archived' })
  status?: CourseStatusName;
}

class PageQuery {
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'page 必须为整数' })
  @Min(1, { message: 'page 最小为 1' })
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'pageSize 必须为整数' })
  @Min(1, { message: 'pageSize 最小为 1' })
  @Max(50, { message: 'pageSize 最大为 50' })
  pageSize?: number = 20;
}

export class ListCoursesQuery extends PageQuery {
  @IsOptional()
  @IsIn(COURSE_STATUSES as unknown as string[], { message: 'status 只能是 draft / active / archived' })
  status?: CourseStatusName;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(32)
  term?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(64, { message: '搜索词最长 64 字' })
  q?: string;
}

export class AdminListCoursesQuery extends ListCoursesQuery {
  /** 软删筛选：exclude（默认）/ include（含已删）/ only（只看已删） */
  @IsOptional()
  @IsIn(['exclude', 'include', 'only'], { message: 'deleted 只能是 exclude / include / only' })
  deleted?: 'exclude' | 'include' | 'only';

  @IsOptional()
  @IsUUID(undefined, { message: 'ownerId 必须是用户 id' })
  ownerId?: string;
}

export class ResetInviteCodeDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'expiresInDays 必须为正整数' })
  @Min(1, { message: 'expiresInDays 必须为正整数' })
  @Max(365, { message: 'expiresInDays 最大 365' })
  expiresInDays?: number;
}

export class JoinCourseDto {
  @IsString({ message: '邀请码必须为字符串' })
  @MaxLength(64, { message: '邀请码过长' })
  inviteCode: string;
}

export class ListMembersQuery extends PageQuery {
  @IsOptional()
  @IsIn(['owner', 'teacher', 'student'], { message: 'role 只能是 owner / teacher / student' })
  role?: 'owner' | 'teacher' | 'student';

  /** 班级 id；none / unassigned 表示未分班 */
  @IsOptional()
  @IsString()
  @MaxLength(36)
  classId?: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(64, { message: '搜索词最长 64 字' })
  q?: string;

  @IsOptional()
  @Transform(toBoolStr)
  @IsIn([true, false], { message: 'includeRemoved 只能是 true / false' })
  includeRemoved?: boolean;
}

export class UpdateMemberDto {
  /** 班级 id 或 null（改为未分班）；字段必须出现 */
  @ValidateIf((o: UpdateMemberDto) => o.classId !== null)
  @IsUUID(undefined, { message: 'classId 必须是班级 id 或 null' })
  classId: string | null;
}

export class ClassNameDto {
  @Transform(trim)
  @IsString({ message: '班级名称必须为字符串' })
  @CodePointLength(1, 40, { message: '班级名称长度须为 1–40 字' })
  name: string;
}

/** POST /courses/:id/teachers：userId 与 email 二选一（互斥由 service 校验） */
export class AddTeacherDto {
  @IsOptional()
  @IsString({ message: 'userId 必须为字符串' })
  userId?: string;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsString({ message: 'email 必须为字符串' })
  @MaxLength(255, { message: '邮箱过长' })
  email?: string;
}

export class TransferOwnerDto {
  @IsDefined({ message: '必须指定 userId' })
  @IsString({ message: 'userId 必须为字符串' })
  userId: string;
}
