import { Global, Module } from '@nestjs/common';

/**
 * 可注入时钟。凡是「以服务端记录的时间点做边界判断」的逻辑（例如 refresh 旋转时间与 10 秒宽限）
 * 都通过它取当前时间，e2e 里用可控时钟覆盖，既能精确测到 10.000 / 10.001 秒的边界，又不用真等。
 */
export const CLOCK = Symbol('CLOCK');

export interface Clock {
  /** 当前时间，毫秒时间戳 */
  now(): number;
}

export class SystemClock implements Clock {
  now(): number {
    return Date.now();
  }
}

@Global()
@Module({
  providers: [{ provide: CLOCK, useClass: SystemClock }],
  exports: [CLOCK],
})
export class ClockModule {}
