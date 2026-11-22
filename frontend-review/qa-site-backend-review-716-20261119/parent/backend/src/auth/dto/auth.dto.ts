import { Transform } from 'class-transformer';
import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';
import { CodePointLength, IsValidPassword } from '../../common/utils/validation';

const trimLower = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;
const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class RegisterDto {
  @Transform(trimLower)
  @IsString({ message: '邮箱必须为字符串' })
  @MaxLength(255, { message: '邮箱过长' })
  @IsEmail({}, { message: '邮箱格式不正确' })
  email: string;

  @IsString({ message: '密码必须为字符串' })
  @IsValidPassword()
  password: string;

  @Transform(trim)
  @IsString({ message: '昵称必须为字符串' })
  @CodePointLength(2, 20, { message: '昵称长度须为 2–20 字' })
  displayName: string;
}

/** 登录只做基本形状校验：格式不对的邮箱按「账号或密码错误」处理，不另给格式提示（避免探测） */
export class LoginDto {
  @IsString({ message: '邮箱必须为字符串' })
  @MinLength(1, { message: '邮箱不能为空' })
  @MaxLength(255, { message: '邮箱过长' })
  email: string;

  @IsString({ message: '密码必须为字符串' })
  @MinLength(1, { message: '密码不能为空' })
  @MaxLength(1024, { message: '密码过长' })
  password: string;
}

export class ChangePasswordDto {
  @IsString({ message: '原密码必须为字符串' })
  @MinLength(1, { message: '原密码不能为空' })
  @MaxLength(1024, { message: '原密码过长' })
  oldPassword: string;

  @IsString({ message: '新密码必须为字符串' })
  @IsValidPassword()
  newPassword: string;
}
