import { Global, Module } from '@nestjs/common';
import { InMemoryRateLimitStore } from './in-memory.store';
import { RateLimitService } from './rate-limit.service';
import { RATE_LIMIT_STORE } from './rate-limit.store';

@Global()
@Module({
  providers: [
    // 预留 Redis：换成实现了 RateLimitStore 的 RedisRateLimitStore 即可
    { provide: RATE_LIMIT_STORE, useClass: InMemoryRateLimitStore },
    RateLimitService,
  ],
  exports: [RATE_LIMIT_STORE, RateLimitService],
})
export class RateLimitModule {}
