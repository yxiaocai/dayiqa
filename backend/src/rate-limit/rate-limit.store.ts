/**
 * 限流计数存储接口。
 * 当前实现为进程内存（InMemoryRateLimitStore）；多实例部署时换成 Redis 实现
 * （INCR + PEXPIRE），只需实现本接口并在 RateLimitModule 里替换 provider，业务代码不用改。
 */
export const RATE_LIMIT_STORE = Symbol('RATE_LIMIT_STORE');

export interface CounterState {
  count: number;
  /** 距离过期的剩余毫秒数 */
  ttlMs: number;
}

export interface RateLimitStore {
  /** 计数 +1；key 不存在时新建并开启 ttlMs 的窗口。 */
  increment(key: string, ttlMs: number): Promise<CounterState>;
  /** 读取当前计数；不存在或已过期返回 null。 */
  peek(key: string): Promise<CounterState | null>;
  /** 把已存在 key 的剩余有效期重设为 ttlMs（触发冷却时从此刻起算）。 */
  expire(key: string, ttlMs: number): Promise<void>;
  delete(key: string): Promise<void>;
  /** 清空（仅测试使用）。 */
  clear(): Promise<void>;
}
