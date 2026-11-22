# 技术选型建议（v1.0）

范围：一所学校、多课程多班级、自建邮箱账号、**响应式 Web（P0，须在常见手机宽度验收）**。不做 SSO、独立 App；微信小程序在网页版完成后再做（接口与鉴权须客户端无关，见 `docs/api.md` 第 2 节）。不做 AI 辅助答疑。

**部署方式（学校自托管或统一云端）按 PRD v1.0 仍未定**（列入「暂不考虑」，本阶段不做决定）。本文只给实现阶段用的技术组合与一句备注，不展开 Compose / 托管方案。

---

## 推荐组合

| 层 | 选型 | 理由 |
| --- | --- | --- |
| 运行时 | Node.js 20+（LTS） | 与 NestJS / Prisma 匹配，团队可维护。 |
| API 框架 | NestJS | 模块化、Guard / Pipe 适合课程隔离与校验硬限制；便于把 `/api/v1` 与 `/api/v1/admin` 分开。 |
| ORM | Prisma 6 + PostgreSQL 16 | 与本稿 schema 一致；迁移可追加手工 SQL（部分唯一、GIN、CHECK）。 |
| 数据库 | PostgreSQL 16 | 事务、行锁（采纳 `FOR UPDATE`）、`pg_trgm` 中文子串搜索。暂不引入 Elasticsearch。 |
| 缓存 / 限流 | Redis | 登录失败（按邮箱、按 IP 分别计数）、加入课程失败、注册/搜索/写操作限流，用 TTL 实现 15 分钟冷却与每分钟配额。进程内计数无法在多实例下正确工作。 |
| 密码 | argon2id（如 `@node-rs/argon2` 或 `argon2`） | 符合权限文档；参数不低于 memory 19 MiB、iterations 2。 |
| 访问令牌 | JWT（HS256 起步，生产建议 RS256/ES256） | Access 15 分钟，只放内存；载荷不要含课内角色。 |
| 刷新令牌 | 不透明随机串 + SHA-256 入库 | 7 天；Web 只走 HttpOnly Cookie，小程序只走响应体；`client_type` 防跨模式。 |
| 对象存储 | S3 兼容（实现期可用 MinIO 或云 OSS） | 预签名 PUT / 签名 GET；桶不公共读。与客户端无关。 |
| 校验 | class-validator + 统一 ValidationPipe | 长度、上传、邀请码等服务端硬限制的落点；前端提示不能代替。 |
| Markdown / XSS | 存储原文；输出侧 DOMPurify 或 `sanitize-html` 白名单 | 见权限文档。公式用 KaTeX 子集，注意公式与图片语法注入。 |
| 文件类型 | MIME + 魔数（文件头）双检 | 不以扩展名为唯一依据；拒 SVG / 伪装文件。 |

搜索：MVP 用 `pg_trgm` + `ILIKE` / similarity，只扫问题标题和正文。题量按单校、单课数千级设计。若日后不够再评估 `zhparser` 或外部搜索，不必现在上。

---

## 实现时建议遵守的边界

- 所有 HTTP 接口挂在 `/api/v1`（含 `/api/v1/auth/*` 与 `/api/v1/admin/*`）。Web 生产用**前端同域反代**，避免把刷新 Cookie 做成跨站问题。
- 鉴权与 CSRF 策略按 `docs/api.md` 第 2 节与 `docs/auth-and-permissions.md` 实现，不要把业务接口改成读 Cookie。
- 首个管理员用部署时的一次性初始化脚本创建，不要把默认密码打进镜像。老师账号由后台开通；临时密码只在开通/重置接口的响应中返回一次，禁止写入日志，并强制改密。管理员不能任教。
- 软删除统一用 Prisma Client Extension 或中间件过滤，避免漏 `deleted_at`。
- 限流与性能数字是已确认的**建议目标**，不是实测 SLA；上线后按规则 15 记录实测对照。与 PRD v1.0 规则 15 一致的目标：工作假设为单校、单课问题量数千级；问题列表 / 通知列表 / 问题详情中位数 < 200 ms、P95 < 500 ms，搜索 P95 < 1 s；高峰同时在线 **300 人**时上述时延仍适用；**5 分钟窗口内 5xx 错误率 < 0.1%**（不含 4xx 与计划内维护）。详见 `docs/api.md` 第 1.4 节。
- 邀请码生成字符集为 `ABCDEFGHJKMNPQRSTUVWXYZ23456789`，长度 ≥ 10，入库大写。
- MVP 无服务端草稿。本地草稿按当前登录用户 ID 隔离；登出时清除该用户在本机的草稿；关闭标签或刷新但不登出时仍可恢复；提交成功后清除。搜索以大小写不敏感子串匹配验收，不规定中文分词器。

---

## 部署备注（不作选型）

PRD v1.0 将部署方式列为「暂不考虑」，本阶段**未定**。实现与联调时需要一份可运行的 Postgres、Redis 与 S3 兼容存储即可；具体是单机进程、容器还是托管服务，等产品/运维决定后再补部署文档。应用应 12-factor：配置来自环境变量（`DATABASE_URL`、JWT 密钥、S3、Redis、`CORS_ORIGINS` / Origin 白名单、`ALLOW_ANONYMOUS_QUESTIONS` 等），不把密钥写入仓库。
