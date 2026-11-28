// 测试进程的环境变量：必须指向独立的测试库，绝不使用开发库。
//
// 数据库隔离（避免多个 `npm test` 同时跑时互相 DROP SCHEMA）：
//  - TEST_BASE_DATABASE_URL：连接串的「基准」，决定主机、账号、密码（默认本机 qa_site_test，可用 TEST_DATABASE_URL 覆盖）；
//  - 每次 `npm test` 的 globalSetup 在同一实例上新建一个只属于本次运行的库 qa_site_test_run_<pid>_<随机>，
//    并把连接串写进 QA_TEST_RUN_DATABASE_URL；测试一律连这个库（TEST_DATABASE_URL），跑完由 globalTeardown 删除。
//  - QA_TEST_SHARED_DB=1 时退回旧行为（直接用基准库，运行前清空 public）：只适用于不能新建数据库的自备库，且同一时刻只能跑一个进程。
export const TEST_BASE_DATABASE_URL =
  process.env.TEST_DATABASE_URL || 'postgresql://qa:qa@127.0.0.1:5432/qa_site_test?schema=public';
export const TEST_DATABASE_URL = process.env.QA_TEST_RUN_DATABASE_URL || TEST_BASE_DATABASE_URL;

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = TEST_DATABASE_URL;
process.env.JWT_ACCESS_SECRET = 'test-secret-test-secret-test-secret-test-secret';
process.env.CORS_ORIGINS = 'https://qa.example.com,http://localhost:3001';
process.env.COOKIE_SECURE = 'true';
// 测试里用 X-Forwarded-For 区分「不同 IP」，以便验证按 IP / 按账号分别计数
process.env.TRUST_PROXY = 'true';
process.env.LOGIN_MAX_FAILURES = '5';
process.env.LOGIN_COOLDOWN_MINUTES = '15';
process.env.REGISTER_MAX_PER_HOUR = '20'
process.env.REFRESH_GRACE_SECONDS = '10';
// 问答 e2e 会用同一用户连续创建大量内容，默认调高；限流专项测试自己改回小值
process.env.QA_WRITE_MAX_PER_MINUTE = '1000';
process.env.UPLOAD_DIR =
  process.env.UPLOAD_DIR || require('path').join(require('os').tmpdir(), `dayiqa-uploads-${process.pid}`);
process.env.UPLOAD_MAX_PER_MINUTE = '1000';
