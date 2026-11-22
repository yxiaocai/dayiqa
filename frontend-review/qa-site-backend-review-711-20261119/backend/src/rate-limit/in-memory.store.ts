import { Injectable } from '@nestjs/common';
import { CounterState, RateLimitStore } from './rate-limit.store';

interface Entry {
  count: number;
  expiresAt: number;
}

@Injectable()
export class InMemoryRateLimitStore implements RateLimitStore {
  private readonly map = new Map<string, Entry>();
  private ops = 0;

  private live(key: string): Entry | undefined {
    const e = this.map.get(key);
    if (e && e.expiresAt <= Date.now()) {
      this.map.delete(key);
      return undefined;
    }
    return e;
  }

  /** 每 1000 次操作顺带清一次过期项，防止内存无限增长 */
  private sweep() {
    if (++this.ops % 1000 !== 0) return;
    const now = Date.now();
    for (const [k, e] of this.map) if (e.expiresAt <= now) this.map.delete(k);
  }

  async increment(key: string, ttlMs: number): Promise<CounterState> {
    this.sweep();
    let e = this.live(key);
    if (!e) {
      e = { count: 0, expiresAt: Date.now() + ttlMs };
      this.map.set(key, e);
    }
    e.count += 1;
    return { count: e.count, ttlMs: e.expiresAt - Date.now() };
  }

  async peek(key: string): Promise<CounterState | null> {
    const e = this.live(key);
    return e ? { count: e.count, ttlMs: e.expiresAt - Date.now() } : null;
  }

  async expire(key: string, ttlMs: number): Promise<void> {
    const e = this.live(key);
    if (e) e.expiresAt = Date.now() + ttlMs;
  }

  async delete(key: string): Promise<void> {
    this.map.delete(key);
  }

  async clear(): Promise<void> {
    this.map.clear();
  }
}
