import { Transform, Type } from 'class-transformer';
import { IsEmail, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { CodePointLength } from '../../common/utils/validation';

const trimLower = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;
const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/** POST /admin/teachers、POST /admin/admins 共用 */
export class CreateAccountDto {
  @Transform(trimLower)
  @IsString({ message: '邮箱必须为字符串' })
  @MaxLength(255, { message: '邮箱过长' })
  @IsEmail({}, { message: '邮箱格式不正确' })
  email: string;

  @Transform(trim)
  @IsString({ message: '昵称必须为字符串' })
  @CodePointLength(2, 20, { message: '昵称长度须为 2–20 字' })
  displayName: string;
}

/** GET /admin/stats。from / to 可选，按创建时间过滤；不返回任何正文。 */
export class AdminStatsQuery {
  @IsOptional()
  @IsString()
  @MaxLength(40, { message: 'from 过长' })
  from?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40, { message: 'to 过长' })
  to?: string;
}

export class ListUsersQuery {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(64, { message: '搜索词最长 64 字' })
  q?: string;

  @IsOptional()
  @IsIn(['student', 'teacher', 'admin'], { message: 'role 只能是 student / teacher / admin' })
  role?: 'student' | 'teacher' | 'admin';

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
