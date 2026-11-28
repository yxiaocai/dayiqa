import { Transform } from 'class-transformer';
import { IsOptional, IsString, IsUUID, ValidateIf } from 'class-validator';
import { CodePointLength } from '../../common/utils/validation';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/** PATCH /users/me。role / email 不在白名单里，传了会被丢掉。 */
export class UpdateMeDto {
  @IsOptional()
  @Transform(trim)
  @IsString({ message: '昵称必须为字符串' })
  @CodePointLength(2, 20, { message: '昵称长度须为 2–20 字' })
  displayName?: string;

  @IsOptional()
  @ValidateIf((_o, v) => v !== null)
  @IsString({ message: '简介必须为字符串' })
  @CodePointLength(0, 500, { message: '简介最多 500 字' })
  bio?: string | null;

  @IsOptional()
  @ValidateIf((_o, v) => v !== null)
  @IsUUID(undefined, { message: 'avatarAttachmentId 必须是附件 id' })
  avatarAttachmentId?: string | null;
}
