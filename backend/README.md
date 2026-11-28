# 师生答疑网站 · 后端

NestJS + TypeScript + Prisma + PostgreSQL。接口前缀 `/api/v1`，统一响应 `{ success, data, meta }`，错误码见 `docs/api.md`。
设计文档在 `docs/`，判定依据为 `/workspace/dayi-qa/prd-rules-v1.0.md`（文末「接口路径与错误码」）。

## 当前进度（课程、问答、通知与搜索已实现）

- **第一阶段**：项目骨架、数据库迁移与种子、账号与会话（注册 / 登录 / 刷新 / 登出 / 改密 / `GET /users/me`）、
  鉴权基础设施（JWT Guard、全局角色、课内角色查询与 Guard）、管理员账号接口（开通老师 / 管理员、用户列表、重置密码）。
- **PRD v1.0.4 / v1.0.5 账号口径**（已落地）：注册只计失败（`EMAIL_TAKEN` + 校验失败）每 IP 每小时 20 次；
  refresh 10 秒宽限（≤ 10.000 秒 → `409 REFRESH_SUPERSEDED`，> 10 秒复用 → 401 + 吊销全部会话 + Web 清 Cookie），可注入时钟。
- **第二阶段（课程模块）**：课程增改查删、归档只读、课程描述 Markdown 外链图片校验（可复用工具）、邀请码（生成 / 重置 / 加入限流）、
  成员（列表 / 移除 / 退出 / 恢复 / 调班）、班级 CRUD、共同授课老师与负责人转让、管理后台课程接口。
- **PRD v1.0.6 / v1.0.7**（已落地代码 + e2e + 文档）：无效邀请码 `400 INVITE_CODE_INVALID`（第 6 次失败 `429`）；外链图片校验改用 unified 11.0.5 + remark-parse 11.0.0
  + remark-gfm 4.0.1 + remark-math 6.0.0（与前端同版本）解析 mdast，只豁免代码（公式内同样校验，v1.0.7 第 11 条）；归档放行 / 409 清单、后台两个 DELETE 等已核对并补测。
  问答 hide / unhide / restore、计数与权限已实现并有正式 e2e；附件归属校验已随上传模块实现。
- **问答、通知、搜索、上传**：已实现并通过下述正式 HTTP e2e；包含规则15.8/15.9与最终采纳可见性/通知entityId增量。
  上传走本地磁盘，PUT/GET 用 HMAC 签名（`POST /uploads/presign`、`POST /uploads/:id/complete`、`GET /attachments/:id/url`、`DELETE /uploads/:id`）。
  另有 `PATCH /users/me`、`GET /users/:id`、`GET /teacher/queue`、`GET /admin/question-queue`、`GET /admin/stats`；`GET /teacher/stats` 对老师返回 501。

## 环境要求

- Node.js ≥ 20.19（已在 Node 24 上验证；Markdown 校验依赖的 remark 全家是纯 ESM，运行时靠 Node 的 `require(esm)`，需 20.19 / 22.12 及以上）
- PostgreSQL ≥ 14（已在 17 上验证；需要 `pg_trgm` 扩展，官方发行版自带）

## 本地启动

```bash
# 1. 安装依赖
npm install

# 2. 准备配置（.env 已被 .gitignore 忽略；字段说明见 .env.example）
cp .env.example .env     # 然后修改 JWT_ACCESS_SECRET、ADMIN_* 等

# 3. 启动本机 PostgreSQL
#    - 有 docker：docker run -d --name qa-pg -e POSTGRES_USER=qa -e POSTGRES_PASSWORD=qa \
#                   -e POSTGRES_DB=qa_site -p 5432:5432 postgres:16
#    - 没有 docker 也没有 root：npm run db:local
#      （用 npm 包 embedded-postgres 自带的真实 PostgreSQL 二进制，数据放在 .pgdata/，
#        自动创建角色 qa/qa 与数据库 qa_site、qa_site_test；停止：scripts/local-pg.sh stop）

# 4. 执行迁移（空库即可；包含 database.md 第 6、7 节的部分唯一索引、CHECK、pg_trgm 等手写 SQL）
npx prisma migrate deploy

# 5. 创建第一位管理员（邮箱 / 密码 / 昵称取自环境变量 ADMIN_EMAIL / ADMIN_PASSWORD / ADMIN_DISPLAY_NAME，幂等）
npm run db:seed

# 6. 启动
npm run build && npm start        # 生产方式
npm run start:dev                 # 开发（watch）
```

服务默认监听 `http://localhost:3000/api/v1`。

### 配置要点（`.env.example`）

| 变量 | 说明 |
| --- | --- |
| `DATABASE_URL` | PostgreSQL 连接串 |
| `JWT_ACCESS_SECRET` | access JWT 密钥，≥ 32 字符，缺失或过短启动即报错 |
| `CORS_ORIGINS` | Origin 白名单（逗号分隔）。同时用于 CORS 与 Web 模式 refresh/logout 的 CSRF 校验 |
| `COOKIE_SECURE` | refresh Cookie 的 Secure 属性，默认 true；生产不允许关闭 |
| `TRUST_PROXY` | 反代层数；登录限流按 IP 计数依赖它。前面没有代理必须是 `false` |
| `LOGIN_MAX_FAILURES` / `LOGIN_COOLDOWN_MINUTES` | 登录失败限流阈值，默认 5 / 15 |
| `REGISTER_MAX_PER_HOUR` | 每 IP 每小时**失败注册**（`EMAIL_TAKEN`、校验失败）上限，默认 20；成功注册不计数 |
| `REFRESH_GRACE_SECONDS` | 已旋转 refresh 的并发宽限秒数，默认 10（边界含正好 10 秒）；0 = 不给宽限 |

## 测试

```bash
npm test
```

e2e 测试直接连真实 PostgreSQL（默认 `postgresql://qa:qa@127.0.0.1:5432/qa_site_test`，可用 `TEST_DATABASE_URL` 覆盖，库名必须含 `test`；
这个库只用作「基准」：决定主机、账号、密码，以及供 globalSetup 连上去建库）。

**每次运行一个独立数据库（可以多个 `npm test` 同时跑）**：`npm test` 的 globalSetup 会
1. 自动启动本机 PG（`scripts/local-pg.sh start`，内部带文件锁，多个进程同时启动不会互相踩；`SKIP_LOCAL_PG=1` 可跳过）；
2. 在同一实例上新建本次运行专属的库 `qa_site_test_run_<pid>_<随机串>`，对它执行 `prisma migrate deploy`（所以每次运行同时验证「迁移能在空库跑通」）；
3. 把连接串写进 `QA_TEST_RUN_DATABASE_URL`，测试（含 spawn 出来的种子脚本）都连这个库；跑完由 globalTeardown 删除（`QA_TEST_KEEP_DB=1` 保留以便排查；被 Ctrl-C / kill 打断遗留的库，下次运行时会按「属主 pid 已不存在」清理）。
此前所有运行共用 `qa_site_test` 并在开头 `DROP SCHEMA public`，两个同时运行的 `npm test` 会把对方正在用的表删掉
（表现为大面积 `relation "users" does not exist`、种子脚本第二次调用退出码 1）；现已根治，并实测两个进程同时跑全部通过。
`QA_TEST_SHARED_DB=1` 退回旧行为（直接用基准库、运行前清空 `public`），只适用于没有建库权限的自备库，且同一时刻只能跑一个进程。
测试默认 `jest --runInBand`（单进程串行）。

覆盖：注册 / 登录 / 限流（按账号、按 IP 分别计数；注册只计失败）/ 刷新轮换、10.000 / 10.001 秒宽限边界（可注入时钟，Web 与小程序各一遍）与复用检测 / Web Cookie 与小程序请求体两种模式不可混用 /
CSRF（缺 `X-Requested-With`、非法 Origin）/ 登出 / 改密后其它会话失效 / 强制改密拦截（含 refresh）/ 管理员开通老师、
用户列表、重置密码后全部会话失效 / 课内角色 Guard / 统一响应与 500 不泄露 / CORS / 日志脱敏 / 迁移索引与约束 / 种子脚本 /
Markdown 外链图片校验（纯函数）/ 课程、邀请码、加入、后台课程、成员、班级、老师、转让（每个接口的成功路径与规则表里的每个错误码，
以及并发：同时重置邀请码、并发加入、并发恢复、并发添加老师、并发转让）。
v1.0.6 / v1.0.7 专项（`test/v106.e2e-spec.ts`、`test/markdown-images.e2e-spec.ts`）：无效码各情形 400 与第 6 次 429、归档放行 / 409 清单逐项、后台两个 DELETE、班级不存在 400、`includeRemoved`、`memberCount` 口径、
Markdown 代码豁免（围栏、`~~~`、缩进、行内、双反引号、未闭合围栏、GFM 表格）与代码外仍拒绝、混合整单拒绝；公式内的外链 / data: / 被禁标签 / 引用式 / `![x]` 一律拒、正常公式（`$a<b$`、`$\frac{1}{2}$`、`$[a](b)$`、`$5`）放行；前后端共用样例 `shared/markdown-image-cases.json` 逐条对跑。2026-11-19 规则15.10增量实际验证：13 个套件、716 条测试全部通过（本增量新增5条正式HTTP e2e，仅测试与文档变更）。本版定向66/全量716/build/tsc各1次，共享127例未skip；711固定双包验收是前版，不计入本增量验证，694及672旧三连/并发也不计入。历史结果、当前版本验证及未覆盖项见 `docs/PROGRESS-2026-11-11.md`；并非宣称所有端点的完整笛卡尔权限矩阵均已覆盖。

**可注入时钟**：`src/common/clock/clock.ts` 的 `CLOCK` 令牌。涉及「以服务端记录的时间点做边界判断」的逻辑（refresh 旋转时间、邀请码过期）
都从它取时间；e2e 用 `TestClock`（`test/helpers.ts`，`ctx.clock.freeze()` / `advance(ms)`）覆盖，不真等。

## 目录结构

```
src/
  main.ts, app.setup.ts        启动与全局配置（前缀、CORS、Cookie、校验、过滤器、响应包装）
  config/                      环境变量读取与校验
  common/                      错误码与异常、全局异常过滤器、响应拦截器、校验工具、日志脱敏、密码哈希、可注入时钟、Markdown 图片校验
  prisma/                      PrismaService
  rate-limit/                  限流存储接口（内存实现，预留 Redis）与限流服务
  auth/                        注册 / 登录 / 刷新 / 登出 / 改密；JWT Guard、角色 Guard、令牌服务
  users/                       GET /users/me
  courses/                     课程 / 邀请码 / 加入 / 成员 / 班级 / 老师 / 转让；管理后台课程接口（admin-courses.controller.ts）
  admin/                       POST /admin/teachers、/admin/admins、GET /admin/users、POST /admin/users/:id/reset-password
  course-access/               课内角色查询（owner / teacher / student）与 CourseRolesGuard，供后续模块复用
prisma/
  schema.prisma, migrations/   表结构与唯一一份迁移（含手写 SQL）；seed.ts
scripts/local-pg.sh            无 docker / root 时的本机 PostgreSQL 启停
test/                          Jest + supertest e2e
```

## 给后续模块的约定

- 默认所有接口都需要登录（全局 `JwtAuthGuard`）；公开接口加 `@Public()`；强制改密期间仍允许的接口加 `@AllowWhenMustChangePassword()`。
- 全局角色限制用 `@Roles(['admin'])`（角色不符默认 404，`{ deniedStatus: 403 }` 可改为 403）。
- 课内权限：`@UseGuards(CourseRolesGuard) @CourseRoles('owner','teacher')`，或注入 `CourseAccessService.assertCourseRole()`。
  非成员、角色不足、课程不存在一律 404；管理员在前台永远不是课内成员。
- 控制器直接返回数据即可被包装为 `{ success, data }`；分页返回 `new Paged(items, { page, pageSize, total })`。
- 业务错误抛 `Errors.*` / `AppException`，不要自己拼错误响应。
- **Markdown 图片校验**：任何保存 Markdown 的接口（提问、回答、追问、课程描述）在落库前调用
  `assertNoExternalImages(text, field)`（`src/common/utils/markdown-images.ts`）；发现外链 / `data:` / 引用式 / 裸 HTML 图片抛
  `400 EXTERNAL_IMAGE_NOT_ALLOWED`，通过则返回 `attachment://` 引用的 id 列表，**附件归属校验留给附件模块**（TODO，未伪造；失败时统一 `400 ATTACHMENT_INVALID`，PRD v1.0.7 第 5 条）。
  **只豁免代码**：用 remark（mdast）区分，遍历跳过 `code` / `inlineCode`；`math` / `inlineMath` 的 value 用不含 remark-math 的 remark-parse + remark-gfm 再解析并走同样检查，另对公式原文跑保守正则（api.md 6.5）；前端必须同版本同插件，且 KaTeX `trust: false`。
  **被拒原因**（v1.0.7 第 14 条，产品经理已批准）：`400 EXTERNAL_IMAGE_NOT_ALLOWED` 的 `details[0]` 为 `{ field, message, reason }`，`reason` ∈ `EXTERNAL_URL` / `DATA_URI` / `IMAGE_REFERENCE` / `HTML_TAG`；多种同时命中取正文位置最靠前的；公式内保守正则命中的 `![…]` 按实际写法归类；引用式的 `message` 用与前端一致的专用文案（`REFERENCE_IMAGE_MESSAGE`），其余沿用原文案。实现见 `src/common/utils/markdown-images.ts`（`ImageViolation`、`firstViolation`）。
  这些包是纯 ESM：编译产物（CommonJS）靠 Node `require(esm)`；jest 在 `jest.config.js` 里自动把它们的依赖树交给 ts-jest 转换。**升级这些库须与前端同步**。
- **仅负责人的接口**：`@UseGuards(CourseRolesGuard, CourseOwnerOnlyGuard) @CourseRoles('owner','teacher')`：学生 / 非成员 404，共同授课老师 403。
- 写入类接口遇归档课程用 `CoursesService.assertNotArchived(courseId)`（409 INVALID_STATE）。
- **不要随手跑 `prisma migrate dev`**：部分唯一索引在 `schema.prisma` 里无法表达，`migrate dev` 会认为存在漂移并试图
  生成「改回全列唯一」的迁移。需要改表结构时手写迁移 SQL，部署只用 `prisma migrate deploy`。

## 相对设计文档的偏离与补充

1. **`refresh_tokens` 新增两列**：`family_id`（会话标识，轮换前后不变，access JWT 的 `sid` 即此值）与
   `revoked_reason`（`rotated / logout / password / admin / reuse`）。原因：
   - 改密要「保留当前会话、吊销其它会话」，小程序的改密请求体里没有 refresh，必须靠 access 里的 `sid` 识别当前会话；
   - 复用检测只应针对「已被轮换」的 token，否则改密后旧设备的陈旧 token 会误伤当前会话。
   `database.md` 3.2 已补上这两列（含 `rotated` 宽限用途与 `revoked_at` 时间戳语义）。
2. **access 立即失效**：JWT Guard 要求 `sid` 对应的会话仍有未吊销、未过期的 refresh。因此登出、改密（其它会话）、管理员重置、
   复用检测之后，对应会话的 access 立刻 401，不必等 15 分钟自然过期。文档只要求 refresh 失效，这是更严格的实现。
3. **Web 模式 login / register 的 Origin 校验**：请求若带了不在白名单内的 `Origin`，返回 `403 CSRF_REJECTED`（防登录 CSRF）；
   没有 `Origin` 的非浏览器调用不受影响。文档只要求 refresh / logout 校验。
4. **`POST /admin/admins`** 一并实现（api.md 第 16 节有，但本阶段清单没列），与开通老师共用一套逻辑。
5. 校验管道用 `whitelist`（剔除未声明字段）而没有 `forbidNonWhitelisted`，因为 api.md 3.1 要求注册时多传的 `role`「一律忽略」而不是报错。
6. 密码哈希用 `@node-rs/argon2`（预编译，无需本机编译环境），参数 memory 19 MiB、iterations 2、argon2id。
7. 本机没有 docker 也没有 root，PostgreSQL 用 npm 包 `embedded-postgres`（真实 PG 17 二进制）启动，见 `scripts/local-pg.sh`。
8. Prisma 会拒绝 AI 代理执行 `prisma migrate reset`，所以测试的全局准备改为自行 `DROP SCHEMA public CASCADE` + `prisma migrate deploy`
   （仅对库名含 `test` 的库生效）。
9. 限流目前用进程内存（`InMemoryRateLimitStore`），单实例可用；多实例必须换成实现了 `RateLimitStore` 的 Redis 版本（接口已预留）。

## 第一阶段的文档矛盾与缺漏（产品经理已在 PRD v1.0.4 / v1.0.5 全部定论，下列为当时的记录与最终结论）

1. **非管理员访问 `/admin/*`**：api.md 第 16 节写「404/403」。按「已登录但无权 → 404」口径实现为 `404 NOT_FOUND`。
2. **改密时原密码错误**：文档没有写状态码。实现为 `400 VALIDATION_ERROR`（`details[0].field = "oldPassword"`），
   避免前端把 401 当成「access 过期」去 refresh；另按用户计数，5 次失败后 15 分钟 `429`。新密码与原密码相同同样 400。
3. **`EMAIL_TAKEN` 与「不泄露邮箱是否存在」**：api.md 1.1 说不能泄露邮箱存在性，1.2 又定义了注册重复邮箱返回 `409 EMAIL_TAKEN`。
   按 1.2 实现。**最终口径（v1.0.4 §1 / v1.0.5 §1）**：保留 `EMAIL_TAKEN`，只计失败注册、每 IP 每小时 20 次，成功不计数；邮件验证放迭代 2。
4. **refresh 复用检测的并发误伤**：**最终口径（v1.0.4 §5 / v1.0.5 §2、§3）**：旋转后 ≤ 10.000 秒再提交 → `409 REFRESH_SUPERSEDED`，不吊销；> 10 秒按复用，
   本次 `401 INVALID_REFRESH_TOKEN` 并吊销该用户全部会话（Web 清 Cookie）。前端仍应保证 refresh 单飞（api.md 2.5）。
5. **登出**：api.md 3.4 写「权限：持有当前 refresh」，没写无效 / 缺失 refresh 时的返回。实现为幂等 `204`（不泄露 token 是否有效）。
6. **时间格式**：最终口径（v1.0.4 §6）统一输出 UTC 的 ISO 8601（`...Z`），文档示例已改为 `Z`。
7. **登录接口对格式不对的邮箱**：不单独返回格式错误（只校验是字符串），按「账号或密码错误」处理并计入限流，避免探测。
8. `docs/database.md` 与 `schema.prisma` 的 PostgreSQL 版本写 16，本机验证用的是 17，迁移里没有用到版本特性。

## 第二阶段（课程模块）相对文档的实现选择

文档没写死、实现时按保守口径选定的地方，**均未改接口契约**；需要产品经理确认的见下一节。

1. **邀请码**：生成 12 位（规则 ≥ 10，库内 CHECK 10–16），`crypto.randomInt` 无取模偏差；`expiresInDays` 为 1–365 的整数，默认 7。
   重置在 `SELECT … FOR UPDATE` 行锁内完成，并发重置只留下最后提交的那个码。
2. **加入课程**：课程必须是 `active` 且码未过期；`draft`、`archived`、已软删、不存在、格式不对、已过期**统一** `400 INVITE_CODE_INVALID`
   「邀请码无效或已过期」（PRD v1.0.6，不再 404），且都计入「按账号 / 按 IP 各 15 分钟 5 次失败」限流（第 6 次 `429 RATE_LIMITED`）。
   码有效之后的结果（`ALREADY_MEMBER` / `MEMBER_REMOVED`）不计失败。主动退出者恢复**同一行**（`database.md` 3.5），班级清空。
3. **成员行复用**：恢复成员、退出后重新加入、老师被取消后重新添加都复用同一行（一人一课至多一行），在籍唯一由部分唯一索引兜底。
4. **移除 / 退出**走同一个 `DELETE /courses/:id/members/:userId`：老师移除学生 → `removed` + 写一条通用 `member_removed` 通知；
   学生本人 → `left`、不发通知；共同授课老师本人退出任教 → 软删（无 removal_kind）；负责人退出 / 被移除 → `409 INVALID_STATE`（须先转让）；
   老师想经此接口移除别的老师 → `403 FORBIDDEN`（应走 `DELETE /courses/:id/teachers/:userId`）。
5. **归档只读的范围**（PRD v1.0.6 §3 / v1.0.7 §4，已逐项核对）：归档后拒绝（`409 INVALID_STATE`）：改课程（归档后只放行单独的 `status: active` 取消归档，其余 409）、重置邀请码、班级增改删、调班、恢复成员；
   加入课程按「无效码」处理。**不拦**：读取、学生退出 / 老师移除学生、增删共同授课老师与转让负责人、删除课程（人事与清理操作）。
6. **学生视角的详情**不含邀请码；**列表**一律不含邀请码（详情才带）。额外字段：`studentCount`（在籍学生数）、`memberCount`（在籍成员总数）、`questionCount`（未软删问题数）。
7. **`GET /courses/:id/members`**：条目 `role` 取 `owner | teacher | student`；老师才返回 `user.email`；`q` 对学生只匹配昵称（不允许借搜索探测邮箱）；
   非本课成员（含非本课老师、管理员）带不带 `includeRemoved` 都是 `404`，学生带 `includeRemoved=true` 才是 `403 FORBIDDEN`。
8. **后台接口**：`GET /admin/courses` 增加 `deleted=exclude|include|only`、`ownerId`、`status`、`term`、`q` 筛选；
   `DELETE /admin/courses/:id`、`DELETE /admin/courses/:id/teachers/:userId` 按 api.md「仅负责人或管理后台」补出后台路径；
   `POST /admin/courses` 的 `ownerId` 不存在 → `404 USER_NOT_FOUND`，存在但不是老师 → `403 ADMIN_CANNOT_BE_COURSE_TEACHER`。
9. **课程描述 Markdown 校验只豁免代码**（PRD v1.0.6 §9、v1.0.7 §1、§11）：围栏（``` / `~~~`，含未闭合）、缩进代码块、行内代码内的图片 / HTML 不参与校验，代码外仍整单拒绝；公式内同样校验（撤销原公式豁免，堵住「$5 … ![](http://evil/x.png) … $10」被整段当作公式的绕过）。
10. **没有新增迁移**：课程模块需要的表、部分唯一索引（在籍成员、课程邀请码、班级名）和 CHECK 约束第一阶段的迁移里已经齐全；
    `npm test` 每次都在空库上重新 `migrate deploy` 验证。

## 第二阶段发现的文档问题（产品经理已在 PRD v1.0.6 / v1.0.7 全部定论，下列为当时的记录与最终结论，均已写入 `api.md`）

已解决：

1. **无效邀请码的状态码** → `400 INVITE_CODE_INVALID`，不区分原因，计入限流（v1.0.6 §1；`api.md` 1.2、5.3）。
2. **「仅 `active`」** → 草稿课程不能加入，老师须先发布（v1.0.6 §2；5.3）。
3. **归档只读边界** → 放行：退出 / 移除学生、增删老师、转让、删课；其余 `409`（v1.0.6 §3、v1.0.7 §4；5.7）。
4. **`includeRemoved=true`** → 非成员 404、学生 403（v1.0.6 §4；5.5）。
5. **404 与 403 并存** → 按 5.2 / 5.6 现状确认，无改动。
6. **后台删除课程 / 移除老师路径** → 补进第 16 节，目标是负责人 `409 INVALID_STATE`（v1.0.6 §5）。
7. **负责人 / 零老师 / 转让错误码**、8. **班级 / 调班错误码** → 全部确认并写入 5.4–5.6（v1.0.6 §6）。
9. **描述 10000 / 学期 32 / `studentCount`、`memberCount`** → 确认，`memberCount` = 在籍学生 + 老师（v1.0.6 §7；5.2）。
10. **`attachment://` 归属校验** → 随附件模块，失败统一 `400 ATTACHMENT_INVALID`（v1.0.6 §8、v1.0.7 §5；1.2、6.5）。
11. **代码块 / 公式是否豁免** → 只豁免代码（公式不豁免）；公式内照常校验（v1.0.6 §9、v1.0.7 §1、§11；6.5）。

本轮没有新的待产品经理确认的实现选择，只有一个留给问答模块的细节问题，见下一节。

## 问答模块前的待确认问题：产品经理已裁定（PRD v1.0.7 第 9、10 条，均已写入 `api.md`）

1. 老师 `DELETE /answers/:id`、`DELETE /comments/:id` 就是软删（7、8 节）。
2. 前台 `unhide` 只清隐藏、`restore` 只清软删；后台 `/admin/*/restore` 一次清除两者（6.4、7.2、8.1、16）。
3. 对不处于对应状态的内容操作一律幂等 `200`，只动自己的状态，计数不重复变动（7.2）。
4. 问题 `commentCount` = 问题下追问 + 回答下追问，只计追问自身及所属回答都有效的；回答隐藏 / 软删 / 恢复时同步调整；回答自身只计其下追问（6、7.2、8.1）。
5. 问题被隐藏后，作者与本课老师仍可操作、其他学生 `404`；问题被软删后，前台除老师恢复外写操作一律 `404`（6.3）。
6. `includeDeleted=true`（问题 / 回答 / 追问列表，仅老师）与老师可 `GET` 已软删问题（6.1、6.3、7、8）。
7. 公式内嵌代码里含 `![…]` 一律拒（保守正则对公式原文生效，内层代码豁免对它不起作用）：产品经理已接受这一取舍（v1.0.7 第 13 条后确认）。
8. 支持 `includeDeleted` 的列表共 4 个，已软删回答 / 追问不另设详情接口；公式内 `attachment://` 与代码外同口径（v1.0.7 第 13 条，已写入 `api.md`）。
9. 附件状态措辞：规则写「`complete` 或 `ready`」，库枚举只有 `pending / ready / attached / aborted`（`complete` 是上传完成这个动作，完成后状态即 `ready`）。api.md 已统一写成「`complete` 或 `ready`（即已完成上传，库内为 `ready`；已挂到本条内容的 `attached` 亦可）」，请产品经理确认是否同意把 `attached` 一并算作合法。
10. 【已与前端对齐，请产品经理知悉】第 14 条的未定义引用式图片：后端对源码（解析出的 code / inlineCode 范围置空后）跑 `/!\[[^\]]*\](?!\(\s*attachment:\/\/)/`，与前端口径一致；`!` 前奇数个反斜杠的 `\![…]` 是转义的字面文字不拒，偶数个（`\\![a][nope]`）拒。副作用（宁严勿松）：文字里恰好出现的 `x![0]`、不完整的 `![x](https://…`（无右括号）也被拒，需字面写请放进代码。
11. 【已解决】KaTeX 版本（PRD v1.0.7 第 15 条第 7 款）：后端不渲染公式、不锁 KaTeX 版本（`katex 0.16.47` 只是 `micromark-extension-math` 的传递依赖，产品经理已同意）。前端已将 `katex` 锁定为 0.19.1（`overrides`，依赖树只保留这一份）；实际渲染用 katex 0.19.1，由 `rehype-katex 7.0.1` 调用，选项 `trust: false`、`throwOnError: false`、`strict: 'ignore'`、`maxSize: 50`、`maxExpand: 1000`、`output: 'htmlAndMathml'`。api.md 第 6.5 节已同步。
12. 【已裁定，规则第 15 条第 1–6 款】软删问题 hide/unhide 返回 404，回答和追问仍幂等 200；采纳自己回答返回 409 CANNOT_ACCEPT_OWN_ANSWER；草稿课程创建及已关闭问题回答/追问均 409 INVALID_STATE；closed 问题采纳/取消采纳保持 closed。通知与搜索必须通过正式 e2e 后才能交付联调。归档课程字段编辑已按规则15.9裁定：仅负责人/后台管理员单独status:active可恢复，混字段或编辑名称/描述/学期仍409，先恢复再修改。


### 2026-11-19 正式验收增量（PST）

- 新增 `test/qa-content.e2e-spec.ts`（44）、`test/qa-state.e2e-spec.ts`（12）、`test/qa-notifications-search.e2e-spec.ts`（9）。用 `npm test -- --runTestsByPath <上述单个文件>` 可复现定向验证。
- 全量 `npm test` 实跑3次，每次13套件/672条通过；双进程同时跑1组，两边也各672通过。`npm run build`、`npx tsc --noEmit -p tsconfig.json` 各通过1次。原始输出在 `logs/verification-2026-11-19/`。
- 本地数据库首次冷启动会继承启动锁的问题已修：`scripts/local-pg.sh` 启动pg_ctl时关闭子进程fd9，避免后续测试永远等flock。
- 以上3次全量及1组双进程验证均为**15.9之前版本（672条）**；15.9新增限制及最新验证结果见下方与进度文件，不将旧验证冒充新代码验证。


### 规则15.9落地验证（2026-11-19，PST）

已重新读取PRD第50–70行确认15.9落盘。隐藏问题PATCH status由作者/本课老师操作返回409 INVALID_STATE，其他已登录用户404、未登录401，必须先unhide；不影响规则9.5其它明确允许操作。归档仅负责人/后台管理员单独status:active恢复，其它字段或混字段409已裁定，不再待确认。

`test/qa-state.e2e-spec.ts` 新增22条（该版34条），定向命令 `npm test -- --runTestsByPath test/qa-state.e2e-spec.ts` 实跑1次34/34；`npm test` 新代码实跑1次13套件694/694；`npm run build` 与 `npx tsc --noEmit -p tsconfig.json` 各实跑1次通过。无断言失败。日志独立存 `logs/verification-2026-11-19-rule15-9/`。**新代码未做三连和双进程；上文3次全量/1组双进程是15.9前的672条版本。**


### 采纳与通知最终增量验证（2026-11-19，PST；历史711条版本）

只读核对PRD可见性/采纳/通知规则无冲突后，按PM确认最小修复：采纳隐藏/软删回答，有采纳权限且可见返回409 INVALID_STATE，不可见优先404；可见但无采纳资格仍403。通知实现未改，api.md §12明确原作者的acceptance_changed.entityId为原回答id，新作者answer_accepted.entityId为新回答id。

`test/qa-state.e2e-spec.ts` 新增17条（当前51条），包含隐藏/软删身份矩阵、作者可见性、失败无副作用，以及HTTP读取通知断言新旧双方entityId。实际执行：

- `npm test -- --runTestsByPath test/qa-state.e2e-spec.ts`：1次，51/51通过。
- `npm test`：1次，13套件711/711通过，失败0。
- `npm run build`、`npx tsc --noEmit -p tsconfig.json`：各1次通过。

独立日志：`logs/verification-2026-11-19-acceptance-final/`（state.log、full.log、build.log、tsc.log、results.txt）。**该历史711条版本未做三连/双进程；694条仅有前一版定向/全量各1次，672条才有旧三连/并发记录。** 更完整的未覆盖边界见进度文件，不宣称所有角色×状态组合已穷尽。


### 规则15.10最小增量（2026-11-19，PST；当前716条版本）

已只读核实PRD第66–68行。业务源码和依赖均不改；`test/qa-questions-core.e2e-spec.ts`新增5条：非隐藏问题的非作者本课老师混status+title/body（各含实际不同/同值）403、问题整行/课程/标签关联/通知保持不变；已有非空editedAt后老师关闭、作者重开均保持原时间。api.md §6.3引用规则第15条第10款，明确合法请求的业务优先级；非法DTO先400保持原样。

本增量独立执行各1次：`npm test -- --runTestsByPath test/qa-questions-core.e2e-spec.ts` 66/66；`npm test` 13套件716/716、失败0、跳过0（共享127例及结构断言参与）；`npm run build`、`npx tsc --noEmit -p tsconfig.json`均exit0。日志：`logs/verification-2026-11-19-rule15-10/`。711固定双包历史验收不代表本增量，未做本版三连/并发；本增量仍待PM另安排验收。
