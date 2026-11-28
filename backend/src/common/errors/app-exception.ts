import { HttpException } from '@nestjs/common';

/** 文档 1.2 节的稳定错误码 */
export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'INVALID_STATE'
  | 'UNAUTHORIZED'
  | 'INVALID_CREDENTIALS'
  | 'INVALID_REFRESH_TOKEN'
  | 'EXTERNAL_IMAGE_NOT_ALLOWED'
  | 'ATTACHMENT_INVALID'
  | 'FORBIDDEN'
  | 'PASSWORD_CHANGE_REQUIRED'
  | 'CSRF_REJECTED'
  | 'ANONYMOUS_NOT_ALLOWED'
  | 'ADMIN_CANNOT_BE_COURSE_TEACHER'
  | 'MEMBER_REMOVED'
  | 'NOT_FOUND'
  | 'USER_NOT_FOUND'
  | 'CONFLICT'
  | 'EMAIL_TAKEN'
  | 'ALREADY_MEMBER'
  | 'PIN_LIMIT_REACHED'
  | 'CANNOT_ACCEPT_OWN_ANSWER'
  | 'REFRESH_SUPERSEDED'
  | 'INVITE_CODE_INVALID'
  | 'QUESTION_LOCKED'
  | 'ANSWER_LOCKED'
  | 'CANNOT_VOTE_OWN'
  | 'PAYLOAD_TOO_LARGE'
  | 'FILE_TOO_LARGE'
  | 'FILE_TYPE_NOT_ALLOWED'
  | 'RATE_LIMITED'
  | 'INTERNAL_ERROR'
  | 'NOT_IMPLEMENTED';

export interface ErrorDetail {
  field: string;
  message: string;
  /** 仅 EXTERNAL_IMAGE_NOT_ALLOWED 带：被拒原因，取值见 api.md 第 6.5 节 */
  reason?: string;
}

export class AppException extends HttpException {
  constructor(
    status: number,
    public readonly code: ErrorCode,
    message: string,
    public readonly details: ErrorDetail[] | null = null,
  ) {
    super({ code, message, details }, status);
  }
}

export const Errors = {
  validation: (details: ErrorDetail[], message = '请求参数不合法') =>
    new AppException(400, 'VALIDATION_ERROR', message, details),
  unauthorized: (message = '请先登录') => new AppException(401, 'UNAUTHORIZED', message),
  invalidCredentials: () => new AppException(401, 'INVALID_CREDENTIALS', '账号或密码错误'),
  invalidRefresh: () => new AppException(401, 'INVALID_REFRESH_TOKEN', '登录状态已失效，请重新登录'),
  forbidden: (message = '无权执行该操作') => new AppException(403, 'FORBIDDEN', message),
  passwordChangeRequired: () =>
    new AppException(403, 'PASSWORD_CHANGE_REQUIRED', '请先修改密码后再继续使用'),
  csrfRejected: () => new AppException(403, 'CSRF_REJECTED', '请求来源校验未通过'),
  notFound: (message = '资源不存在') => new AppException(404, 'NOT_FOUND', message),
  conflict: (code: ErrorCode, message: string) => new AppException(409, code, message),
  inviteCodeInvalid: () => new AppException(400, 'INVITE_CODE_INVALID', '邀请码无效或已过期'),
  refreshSuperseded: () =>
    new AppException(409, 'REFRESH_SUPERSEDED', '登录凭证刚刚被刷新过，请稍后重试'),
  rateLimited: (message = '尝试次数过多，请稍后再试') =>
    new AppException(429, 'RATE_LIMITED', message),
  notImplemented: (message = '该接口暂未开放') => new AppException(501, 'NOT_IMPLEMENTED', message),
};
