# 后端首轮验收意见回复（v0.3.2）

> v1.0 注：PRD 已定稿为 v1.0，原「待用户复核」的产品经理决定用户已全部接受，现行口径见 `prd-rules-v1.0.md` 与 `docs/prd-rules-v1.0-alignment.md`。本文仍为对首轮验收的历史回复，不改写意见原文。

> v0.3.3 注：下文引用验收意见原文时保留「再次批准」「重新邀请」「approve」等旧称，仅作历史对照。现行口径为「恢复成员」（`POST /courses/:id/members/:userId/restore`），不以批准、重新邀请或 `…/approve` 为现行接口。文首对照表已在 v0.3.3 改口。

- 对照：`/workspace/dayi-qa/reviews/backend-review-v1.md`（1 条阻塞、9 条建议）
- 规则：`/workspace/dayi-qa/prd-rules-v0.3.md`（v0.3.2）
- 文档版本：`/workspace/dayi-qa/backend/` 已升至 **v0.3.2**（`docs/api.md`、`database.md`、`auth-and-permissions.md`、`tech-stack.md`、`prisma/schema.prisma`、`package.json`）
- 说明：验收意见撰写时针对的是早于 v0.3.1 收口的措辞。若干建议在 v0.3.1 已改过，本轮核对全文一致性，并按 v0.3.2 与验收原文补齐缺口。强制改密期间 `POST /auth/refresh` 仍为 `403`，本轮不改。

---

## 1. 【阻塞】前台 `POST /courses` 不允许管理员开课并成为负责人

**意见：** 前台 `POST /courses` 仅允许系统角色为老师的账号。管理员建课只走 `/api/v1/admin`，并指定一名老师为负责人，管理员本人不成为课程老师。删除「管理员若在前台开课，同时成为负责人」的表述与实现。

**处理方式：** 已彻底收口，并全文扫除旧表述。

- 前台 `POST /courses`：**仅**全局角色 `teacher`。管理员或学生调用一律 `403 FORBIDDEN`，管理员**不会**因此成为课程负责人。
- 管理员只能 `POST /admin/courses`，请求体**必须**带 `ownerId`（缺省 `400 VALIDATION_ERROR`）；`ownerId` 必须是已开通的全局 `teacher`，不能是管理员或学生，否则 `403 ADMIN_CANNOT_BE_COURSE_TEACHER`。
- 权限矩阵「创建课程」行：管理员前台为 ✗ `403 FORBIDDEN`，管理后台为 ✓ 且必须指定老师 `ownerId`。

**文档位置：**

- `docs/api.md`：变更记录 v0.3.2 第 1 条；第 5.2 节 `POST /courses`；第 16 节 `POST /admin/courses`
- `docs/auth-and-permissions.md`：§2.1 矩阵「创建课程」行及段落后「创建课程口径（阻塞项收口）」
- 对照表：`docs/api.md` 文首 PRD 规则 13、产品决定第 5 条

**结果：已解决。**

---

## 2. 【建议】`POST /courses/:id/teachers` 不得接受管理员

**意见：** 目标 `userId` 若为管理员，一律 400/403 拒绝。后台转让负责权同样只能转给老师账号。清理「不推荐但仍允许」的措辞。

**处理方式：** v0.3.1 已改为拒绝；本轮复核无「或管理员，不推荐」残留。添加共同授课、转让负责人（前台与后台）若目标为管理员，一律 `403 ADMIN_CANNOT_BE_COURSE_TEACHER`。转让目标还必须已是本课共同授课老师（因此必为全局 `teacher`）。

**文档位置：** `docs/api.md` 第 5.6 节 `POST /courses/:id/teachers`、`POST /courses/:id/owner/transfer`；第 16 节对应后台接口；`docs/auth-and-permissions.md` §1 原则。

**结果：已处理（v0.3.1 落地，v0.3.2 复核无旧措辞）。**

---

## 3. 【建议】非学生提交 `isAnonymous: true` 须服务端拒绝

**意见：** 匿名仅限学生，须服务端强制。非学生提交一律拒绝。功能仍为 P1，但权限校验现在写进接口约定。

**处理方式：** v0.3.1 已落地：仅学生可以匿名提问；课程负责人或共同授课老师提交 `isAnonymous: true`（或 `anonymous: true`）返回 `403 ANONYMOUS_NOT_ALLOWED`。创建后不可改匿名状态。管理员不能任教，前台亦不能以此提问。

**文档位置：** `docs/api.md` 第 6.2 节提问、第 4.5 节序列化、错误码表、变更记录 v0.3.1 第 3 条；`docs/auth-and-permissions.md` 匿名小节；`prisma/schema.prisma` `Question.isAnonymous` 注释。

**结果：已处理（v0.3.1 落地，本轮维持）。**

---

## 4. 【建议】「再次批准」与「重新邀请」合并为「恢复成员」

**意见：** 统一产品文案为「恢复成员」。老师在成员管理中一点即恢复在籍，不发邮件、不生成/不要求邀请码。主动退出者仍走当前有效邀请码。

**处理方式：** v0.3.1 已用 `POST /courses/:id/members/:userId/restore` 取代 `…/approve`；废除待审批设计。行为：立即恢复在籍，不发邮件、不用邀请码；仅适用于 `removal_kind = removed` 的已移除学生，其它状态 `409 INVALID_STATE`。被移除后再用邀请码自行加入仍为 `403 MEMBER_REMOVED`。主动退出走当前有效邀请码，不走本接口。

**文档位置：** `docs/api.md` 第 5.5 节、变更记录 v0.3.1 第 6 条；`docs/auth-and-permissions.md` §2.1；`database.md` §3.5 `removal_kind`。

**结果：已处理（v0.3.1 落地，本轮维持）。**

---

## 5. 【建议】写入并发与 5xx 非功能目标

**意见：** 补充：单校高峰同时在线 300 人时，列表/详情中位数 < 200 ms、P95 < 500 ms，搜索 P95 < 1 s 仍适用；5xx 错误率 < 0.1%（5 分钟窗口，不含 4xx 与计划内维护）。

**处理方式：** 已写入建议目标（非实测）。

**文档位置：** `docs/api.md` 第 1.4 节「响应时间与并发」；PRD 规则 15 对照表；`docs/tech-stack.md`「实现时建议遵守的边界」。

**结果：已处理。**

---

## 6. 【建议】Markdown 只允许本站 `attachment://` 图片，拒绝外部图片

**意见：** 服务端净化或校验正文：只允许本站 `attachment://` 图片；剥离或拒绝 `![](http(s)://…)`。文字外链可保留。不要把净化只放在前端。

**处理方式：** v0.3.1 已按「拒绝、不静默剥离」落地。保存时若正文含外部图片、`data:` 或裸 `<img>`，返回 `400 EXTERNAL_IMAGE_NOT_ALLOWED`。文字链接保留 http(s)，渲染时 `rel=noopener nofollow`。附件 id 须属于当前用户、同一课程、已 `complete`。

**文档位置：** `docs/api.md` 第 6.5 节、错误码表、变更记录 v0.3.1；`docs/auth-and-permissions.md` XSS 约定；`docs/database.md` `questions.body` 说明。

**结果：已处理（v0.3.1 落地，本轮维持）。**

---

## 7. 【建议】班级筛选定义「未分班」，选班时排除未分班

**意见：** 列表与置顶增加 `classId=unassigned`（或等价取值）只看未分班；传入具体班级 ID 时不得包含 `classId` 为空的问题；不传或 `all` 返回全部（含未分班）。

**处理方式：** 采纳，并兼容 v0.3.1 已公布的 `none`。

| 取值 | 含义 |
| --- | --- |
| 不传，或 `all` | 全部（含已分班与未分班） |
| 具体班级 UUID | 仅该班，**不含**未分班 |
| `none` 或 `unassigned`（同义，大小写不敏感） | 仅未分班 |

课程问题列表顶部的置顶采用同一口径。`none` / `unassigned` / `all` 须作为字面量识别，不得当成非法 UUID。

**文档位置：** `docs/api.md` 第 6.0 节（适用于问题列表、搜索、教师队列、后台队列及置顶）；`docs/database.md` §3.6。

**结果：已处理。** 对前端：可继续用 `none`，也可改用 `unassigned` / `all`。

---

## 8. 【建议】迁移中落实部分唯一索引，并写出具体 SQL

**意见：** Prisma 普通 `@@unique` 须在迁移中改为部分唯一，避免软删后再恢复/重开撞唯一约束。验收原文另要求写出采纳相关部分唯一（或等效）SQL。

**处理方式：** 仍使用 `questions.accepted_answer_id`（一题一行，单列天然最多一条已采纳；产品策略仍为后写覆盖）。补充：

- 部分唯一：`CREATE UNIQUE INDEX uq_questions_accepted_answer_id ON questions (accepted_answer_id) WHERE accepted_answer_id IS NOT NULL;`
- 并发：`SELECT … FOR UPDATE` 锁问题行后再更新；改采纳不得加 `WHERE accepted_answer_id IS NULL`（该条件只适合「尚无采纳才写入」的辅助检测，不能替代行锁，也不能用于改采纳）。
- 同步给出邮箱、邀请码、在籍成员、班级名、标签的部分唯一 SQL，以及软删后再恢复不得冲突的验收说明。

**文档位置：** `docs/database.md` 第 6 节（采纳 SQL）、第 7 节（迁移手工 SQL 全文）；`prisma/schema.prisma` 文件头与 `acceptedAnswerId` 注释。

**结果：已处理。** 实现阶段须把第 7 节 SQL 写入同一迁移，不能只依赖 Prisma 生成的全列唯一。

---

## 9. 【建议】写死管理员重置、临时密码登录与强制改密 / 会话作废口径

**意见：** `mustChangePassword` 在临时密码与老师首次登录均生效；管理员重置后该账号全部会话立即失效；强制改密完成后再发新会话。继续保持无自助「忘记密码」接口。

**处理方式：** 口径已在 v0.3.1 写死，本轮再确认并补充登录页文案。强制改密期间 `POST /auth/refresh` **仍为** `403 PASSWORD_CHANGE_REQUIRED`（验收要求维持不变）。

- 老师首次登录、管理员重置后：`mustChangePassword = true`。
- 管理员重置：临时密码只在响应中返回一次、不写日志；**立即作废该账号全部会话**（所有端、所有 `client_type`）。
- 临时密码登录后仅允许改密 / 登出 / `GET /users/me`；其它接口含 refresh 一律 `403`。
- `POST /auth/change-password` 成功：清除标志，作废其它会话，旋转并重签**当前**会话，响应带回新的 `accessToken`（Web 更新 Cookie，小程序发新 `refreshToken`）。
- MVP **没有**自助找回接口；登录页文案「忘记密码请联系管理员重置」。

**文档位置：** `docs/api.md` 第 3.1 / 3.5 节、第 16 节 `reset-password`、第 17 节第 8 条、变更记录 v0.3.2 第 6 条；`docs/auth-and-permissions.md` §3.2–3.3。

**结果：已处理（维持 refresh=403）。**

---

## 10. 【建议】邀请码字符集与产品对齐

**意见：** 字符集 `ABCDEFGHJKMNPQRSTUVWXYZ23456789`，至少 10 位，存储大写，比对不敏感。

**处理方式：** 文档与生成规则已改为上述字符集（不再只写「去掉 `0O1Il`」）。存储统一大写，比对前将输入转大写。

**文档位置：** `docs/api.md` 第 1.3 节硬限制、第 5.3 节重置邀请码；`docs/database.md` §3.3 `join_code`、第 7 节应用层约定；`docs/auth-and-permissions.md` §2.1 段后说明；`docs/tech-stack.md` 边界；`prisma/schema.prisma` `Course.joinCode` 注释。

**结果：已处理。**

---

## 对照 PRD v0.3.2 一并同步的条目

| PRD / 验收补充 | 处理 | 位置 |
| --- | --- | --- |
| 一门课里一名学生同一时刻只属于一个班级 | `course_members` 仅一列可空 `class_id`，调班即覆盖。调班接口为已有的 `PATCH /courses/:id/members/:userId`（`{ "classId" }` 或 `null`），本轮明确命名为「调班」。 | `docs/api.md` 第 5.5 节；`docs/database.md` §3.5；`docs/auth-and-permissions.md` 矩阵「调班」行；schema `CourseMember.classId` 注释 |
| 强制改密期间 refresh=403 | 维持不变 | 见上文第 9 条 |
| 无服务端草稿（第 7 条） | 验收「已对齐」；本轮在客户端注意中写明：不要实现 `POST /drafts`，草稿只在浏览器本地，追问不做本地草稿 | `docs/api.md` 第 17 节第 7 条；`docs/tech-stack.md` |
| 搜索以大小写不敏感子串匹配验收，不规定中文分词器 | 已写入；实现仍可用 `pg_trgm` / `ILIKE` | `docs/api.md` 搜索节与规则 8 对照表；`docs/database.md` §5 |
| 响应式 Web 为 P0；小程序在网页版之后，接口客户端无关 | 已补充 | `docs/api.md` 第 17 节第 9 条；`docs/tech-stack.md` 范围段 |
| 登录页「忘记密码请联系管理员重置」 | 已补充 | `docs/api.md` 第 3.5、17 节 |

---

## 对前端有影响的接口与约定

1. **前台 `POST /courses`：** 管理员调用为 `403 FORBIDDEN`，不要再走前台开课；后台用 `POST /admin/courses` 且必填老师 `ownerId`。（v0.3.1 已有，本轮文档全面一致。）
2. **`classId` 筛选：** 继续支持 `none`；新增同义 `unassigned`，以及 `all`（等价于不传）。置顶与列表同一口径。具体班级 id **不含**未分班。
3. **调班：** 使用 `PATCH /courses/:id/members/:userId`，body `{ "classId": "<id>" | null }`。无新路径。一名学生在一门课同一时刻只有一个班级。
4. **邀请码：** 字符集收窄为 `ABCDEFGHJKMNPQRSTUVWXYZ23456789`（无 `I`/`L`）；展示与存储为大写；用户输入比对不区分大小写。
5. **登录页：** 展示「忘记密码请联系管理员重置」，不要做自助找回入口。强制改密期间 refresh 仍 403，整页刷新须用临时密码重新登录。
6. **不要调用服务端草稿接口**（MVP 不提供）。提交成功后由前端清本地草稿。
7. 以下为 v0.3.1 已同步、本轮维持：`POST …/members/:userId/restore`（不再使用 `approve`）；老师匿名提问 `403 ANONYMOUS_NOT_ALLOWED`；外链图片 `400 EXTERNAL_IMAGE_NOT_ALLOWED`；管理员加为课内老师 `403 ADMIN_CANNOT_BE_COURSE_TEACHER`。

---

## 仍需产品确认的点

1. ~~PRD v0.3.2 中「产品经理决定，待用户复核」的条文，本轮已全部按该决定落入文档。若复核驳回其中任一条，需要再改接口约定。~~ **v1.0 更新：用户已全部接受，上述条文现为已确认，无需再等复核。**
2. 班级筛选默认对外字面量：文档以 `none` 为已公布取值，并兼容 `unassigned` / `all`。前端设计稿若只写 `unassigned`，可以直接用，无需再改后端约定。
3. 采纳并发策略仍为**后写覆盖**（与验收「已对齐」一致），未改为「首次写入获胜」。`WHERE accepted_answer_id IS NULL` 只作为文档中说明的反例/辅助，不用于改采纳。
4. 部署方式（自托管或统一云端）仍按 PRD「暂不考虑」，`tech-stack.md` 仅保留一句备注。
