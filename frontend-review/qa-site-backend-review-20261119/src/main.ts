import 'dotenv/config';
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';
import { SafeLogger } from './common/logging/safe-logger';
import { APP_CONFIG, AppConfig } from './config/app-config';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { logger: new SafeLogger() });
  configureApp(app);
  app.enableShutdownHooks();
  const cfg = app.get<AppConfig>(APP_CONFIG);
  await app.listen(cfg.port);
  new SafeLogger().log(`服务已启动：http://localhost:${cfg.port}/api/v1`);
}

bootstrap().catch((e) => {
  // 启动失败（配置缺失等）：只打印消息，不打印可能含连接串的对象
  console.error(e instanceof Error ? e.message : 'bootstrap failed');
  process.exit(1);
});
