import { ConsoleLogger, LogLevel } from '@nestjs/common';
import { redactAny } from './redact';

/**
 * 脱敏日志：继承 Nest 的 ConsoleLogger，所有消息在输出前经过 redactAny。
 * 即使业务代码误把请求体或异常对象丢给 logger，密码 / 临时密码 / token 也不会落盘。
 */
export class SafeLogger extends ConsoleLogger {
  constructor(levels?: LogLevel[]) {
    super();
    if (levels) this.setLogLevels(levels);
  }

  private clean(message: unknown): unknown {
    return typeof message === 'string' ? redactAny(message) : redactAny(message);
  }

  log(message: any, ...optionalParams: any[]) {
    super.log(this.clean(message), ...optionalParams.map((p) => (typeof p === 'string' ? p : this.clean(p))));
  }
  error(message: any, ...optionalParams: any[]) {
    super.error(this.clean(message), ...optionalParams.map((p) => this.clean(p)));
  }
  warn(message: any, ...optionalParams: any[]) {
    super.warn(this.clean(message), ...optionalParams.map((p) => (typeof p === 'string' ? p : this.clean(p))));
  }
  debug(message: any, ...optionalParams: any[]) {
    super.debug(this.clean(message), ...optionalParams.map((p) => (typeof p === 'string' ? p : this.clean(p))));
  }
  verbose(message: any, ...optionalParams: any[]) {
    super.verbose(this.clean(message), ...optionalParams.map((p) => (typeof p === 'string' ? p : this.clean(p))));
  }
}
