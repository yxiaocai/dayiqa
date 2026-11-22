import { ValidationError, ValidationPipe } from '@nestjs/common';
import {
  ValidationArguments,
  ValidationOptions,
  registerDecorator,
} from 'class-validator';
import { Errors, ErrorDetail } from '../errors/app-exception';
import { codePointLength } from './misc';
import { passwordRuleError } from './password';

/** 码点长度校验（api.md 1.3：按 Unicode 码点，不按字节） */
export function CodePointLength(min: number, max: number, options?: ValidationOptions) {
  return (object: object, propertyName: string) =>
    registerDecorator({
      name: 'codePointLength',
      target: object.constructor,
      propertyName,
      options,
      validator: {
        validate: (v: unknown) =>
          typeof v === 'string' && codePointLength(v) >= min && codePointLength(v) <= max,
        defaultMessage: (a: ValidationArguments) => `${a.property} 长度须为 ${min}–${max} 字`,
      },
    });
}

/** 密码规则校验：8–64 位，字母 + 数字 */
export function IsValidPassword(options?: ValidationOptions) {
  return (object: object, propertyName: string) =>
    registerDecorator({
      name: 'isValidPassword',
      target: object.constructor,
      propertyName,
      options,
      validator: {
        validate: (v: unknown) => passwordRuleError(v) === null,
        defaultMessage: (a: ValidationArguments) =>
          passwordRuleError((a.object as Record<string, unknown>)[a.property]) ?? '密码不合法',
      },
    });
}

function flatten(errors: ValidationError[], prefix = ''): ErrorDetail[] {
  const out: ErrorDetail[] = [];
  for (const e of errors) {
    const field = prefix ? `${prefix}.${e.property}` : e.property;
    if (e.constraints) {
      out.push({ field, message: Object.values(e.constraints)[0] });
    }
    if (e.children?.length) out.push(...flatten(e.children, field));
  }
  return out;
}

/**
 * 全局校验管道：
 *  - whitelist：未声明字段一律剔除（如注册时多传的 role 被忽略，api.md 3.1）；
 *  - 校验失败统一 400 VALIDATION_ERROR，details 为 [{ field, message }]。
 */
export function createValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true,
    transform: true,
    stopAtFirstError: true,
    exceptionFactory: (errors) => Errors.validation(flatten(errors)),
  });
}
