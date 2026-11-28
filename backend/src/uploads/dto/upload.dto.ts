import { Type } from 'class-transformer';
import { IsInt, IsString, IsUUID, MaxLength, Min } from 'class-validator';

/** POST /uploads/presign。大小与类型的业务拒绝在服务里做，以便返回 413 / 415 而不是一律 400。 */
export class PresignDto {
  @IsString({ message: 'filename 必须为字符串' })
  @MaxLength(255, { message: '文件名过长' })
  filename: string;

  @IsString({ message: 'contentType 必须为字符串' })
  @MaxLength(127, { message: 'contentType 过长' })
  contentType: string;

  @Type(() => Number)
  @IsInt({ message: 'size 必须为整数' })
  @Min(0, { message: 'size 不能为负数' })
  size: number;

  @IsUUID(undefined, { message: 'courseId 必须是课程 id' })
  courseId: string;
}
