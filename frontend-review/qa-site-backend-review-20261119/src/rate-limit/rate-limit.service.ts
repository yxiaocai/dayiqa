import { Inject, Injectable } from '@nestjs/common';
import { APP_CONFIG, AppConfig } from '../config/app-config';
import { Errors } from '../common/errors/app-exception';
import { RATE_LIMIT_STORE, RateLimitStore } from './rate-limit.store';

const MINUTE = 60_000;

/**
 * 限流服务。
 *
 * 登录失败（规则 2）：按「规范化邮箱」与「IP」两个维度分别计数，
 * 任一维度连续失败达到阈值即触发 15 分钟冷却；换 IP 不会清零账号计数。
 * 存在 / 不存在的账号走同一套计数与同一条 429 口径，避免枚举。
 *
 * 成功登录只清零该账号维度的计数，不清零 IP 维度，防止攻击者拿自己的账号
 * 穿插成功登录来重置 IP 计数、绕过「按 IP」限制做撞库。
 */
@Injectable()
export class RateLimitService {
  constructor(
    @Inject(RATE_LIMIT_STORE) private readonly store: RateLimitStore,
    @Inject(APP_CONFIG) private readonly cfg: AppConfig,
  ) {}

  private get cooldownMs() {
    return this.cfg.loginCooldownMinutes * MINUTE;
  }

  private emailKey(email: string) {
    return `login:email:${email}`;
  }
  private ipKey(ip: string) {
    return `login:ip:${ip}`;
  }

  /** 冷却中则抛 429（不区分账号是否存在） */
  async assertLoginAllowed(email: string, ip: string): Promise<void> {
    const [byEmail, byIp] = await Promise.all([
      this.store.peek(this.emailKey(email)),
      this.store.peek(this.ipKey(ip)),
    ]);
    const max = this.cfg.loginMaxFailures;
    if ((byEmail && byEmail.count >= max) || (byIp && byIp.count >= max)) {
      throw Errors.rateLimited('尝试次数过多，请稍后再试');
    }
  }

  async recordLoginFailure(email: string, ip: string): Promise<void> {
    for (const key of [this.emailKey(email), this.ipKey(ip)]) {
      const s = await this.store.increment(key, this.cooldownMs);
      if (s.count >= this.cfg.loginMaxFailures) {
        // 达到阈值：冷却从此刻起算整整 15 分钟
        await this.store.expire(key, this.cooldownMs);
      }
    }
  }

  async recordLoginSuccess(email: string): Promise<void> {
    await this.store.delete(this.emailKey(email));
  }

  /** 管理员重置密码后解除该账号的登录冷却 */
  async clearLoginCounters(email: string): Promise<void> {
    await this.store.delete(this.emailKey(email));
  }

  /** 通用「窗口内最多 limit 次」限流：第 limit+1 次起抛 429 */
  async consume(key: string, limit: number, windowMs: number, message = '请求过于频繁，请稍后再试') {
    const s = await this.store.increment(key, windowMs);
    if (s.count > limit) throw Errors.rateLimited(message);
  }

  /** 改密时校验原密码的失败计数（按用户），防止拿到 access 后暴力猜原密码 */
  async assertPasswordChangeAllowed(userId: string) {
    const s = await this.store.peek(`pwchg:${userId}`);
    if (s && s.count >= this.cfg.loginMaxFailures) {
      throw Errors.rateLimited('尝试次数过多，请稍后再试');
    }
  }
  async recordPasswordChangeFailure(userId: string) {
    const key = `pwchg:${userId}`;
    const s = await this.store.increment(key, this.cooldownMs);
    if (s.count >= this.cfg.loginMaxFailures) await this.store.expire(key, this.cooldownMs);
  }
  async clearPasswordChangeFailures(userId: string) {
    await this.store.delete(`pwchg:${userId}`);
  }
}
