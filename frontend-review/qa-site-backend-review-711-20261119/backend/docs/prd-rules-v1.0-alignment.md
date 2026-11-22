# PRD v1.0「接口路径与错误码」对照

- 规则：`/workspace/dayi-qa/prd-rules-v1.0.md`（v1.0.7，定稿，已确认）文末「接口路径与错误码」，以及已确认的 v0.3.2 / v0.3.3 条文
- 文档：`/workspace/dayi-qa/backend/docs/api.md`（已升至 v1.0.7）及配套 `auth-and-permissions.md`、`database.md`、`tech-stack.md`
- 原则：路径均相对于 `/api/v1`。文末表为测试判定依据；冲突时以规则为准并改文档。仅措辞不同、含义相同的标为「一致」并注明。
- 结论：**文末路径 / 错误码与 `api.md` 完全一致**（含 v1.0.3 补明的 `PATCH /admin/courses/:id` 越权与失败错误码）。原「待用户复核」条文已全部确认为现行规则。部署方式按 v1.0 仍未定。

---

## 一、规则文末对照表（11 条）

### 1. 管理员或学生在前台开课 — 一致

- **规则原文：** `POST /courses` → `403 FORBIDDEN`，不得创建课程，管理员不会成为负责人
- **文档现状：** `api.md` 第 5.2 节：仅全局 `teacher`；管理员、学生一律 `403 FORBIDDEN`，管理员不会成为负责人。`auth-and-permissions.md` §2.1 矩阵「创建课程」行相同。

### 2. 管理员在后台开课 — 一致

- **规则原文：** `POST /admin/courses`，必须带 `ownerId`。缺 `ownerId`：`400 VALIDATION_ERROR`；目标不是老师：`403 ADMIN_CANNOT_BE_COURSE_TEACHER`
- **文档现状：** 第 16 节同路径、同错误码；`ownerId` 必须是已开通的全局 `teacher`，不能是管理员或学生；管理员本人不能成为负责人。

### 2.1 管理员在后台编辑课程 — 一致（v1.0.3 补明）

- **规则原文：** `PATCH /admin/courses/:id`。仅管理员可成功。未登录：`401 UNAUTHORIZED`。已登录的老师或学生（即使是该课负责人）：`404 NOT_FOUND`，课程数据不变。此处历史规则由规则第 15 条第 8 款补充：归档后仅放行单独 `status: active`，其它修改仍 `409 INVALID_STATE`、数据不变。名称不合法（不足 2 字、仅空格、超过 60 字）：`400 VALIDATION_ERROR`，数据不变。描述含外链图片：`400 EXTERNAL_IMAGE_NOT_ALLOWED`。归档与名称校验同样适用于 `PATCH /courses/:id`。
- **文档现状：** 第 16 节同路径、同错误码；第 5.2 节前台 `PATCH /courses/:id` 写明相同的归档与名称校验错误码。老师改课程走前台，不走本后台路径。

### 3. 将管理员加为课程老师或负责人（前台或后台，含转让） — 一致

- **规则原文：** 如 `POST /courses/:id/teachers`、`POST /admin/courses/:id/teachers`、`POST /admin/courses/:id/owner/transfer` → `403 ADMIN_CANNOT_BE_COURSE_TEACHER`
- **文档现状：** 添加共同授课（前台 / 后台）、后台转让、以及前台 `POST /courses/:id/owner/transfer` 均写明：若目标全局角色为 `admin`，返回 `403 ADMIN_CANNOT_BE_COURSE_TEACHER`（即使其不在共同授课名单，也不改用其它错误码）。规则示例未列出前台转让路径，文档已按「前台或后台，含转让」覆盖。

### 4. 恢复被移除的学生 — 一致

- **规则原文：** `POST /courses/:id/members/:userId/restore`；成功后学生直接在籍，无需邀请码或邮件
- **文档现状：** 第 5.5 节同路径、同行为。仅 `removal_kind = removed` 可用，其它状态 `409 INVALID_STATE`（规则未写该分支，属文档补充，不冲突）。
- **说明：** PRD「确认记录」里仍有一句历史表述「必须由老师再次批准」。已确认的规则 3、v0.3.2 第 6 条与文末本表均以「恢复成员」为准；文档对齐现行口径，不以该历史句子为接口名。

### 5. 被移除学生凭邀请码自行加入 — 一致（规则未写死路径）

- **规则原文：** 「加入课程接口」→ `403 MEMBER_REMOVED`
- **文档现状：** 路径为 `POST /courses/join`；`removal_kind = removed` 时即使码有效也返回 `403 MEMBER_REMOVED`，须走「恢复成员」。

### 6. 老师提交匿名提问 — 一致（规则未写死路径）

- **规则原文：** 提问接口，`isAnonymous: true` → `403 ANONYMOUS_NOT_ALLOWED`（负责人或共同授课）
- **文档现状：** `POST /courses/:courseId/questions`；`isAnonymous` 与 `anonymous` 同义；课内老师提交 `true` 为 `403 ANONYMOUS_NOT_ALLOWED`。管理员不能任教，前台也不能以此提问。

### 7. Markdown 在代码之外含外链 / `data:` / 裸 `<img>` — 一致（v1.0.6 / v1.0.7 修订：只豁免代码，公式内同样校验）

- **规则原文：** 保存提问 / 回答 / 追问等 → `400 EXTERNAL_IMAGE_NOT_ALLOWED`，整单拒绝，不部分保存；不允许「剥离后保存」。课程描述同样适用（`POST /courses`、`PATCH /courses/:id`、`POST /admin/courses`、`PATCH /admin/courses/:id`）
- **文档现状：** 第 6.5 节适用于提问、回答、追问/评论的创建与编辑；课程描述同样适用（前台 `POST /courses`、`PATCH /courses/:id`，后台 `POST /admin/courses`、`PATCH /admin/courses/:id`）；整单拒绝，不允许剥离后保存。

### 8. 强制改密期间调用 refresh 或白名单外任何接口 — 一致

- **规则原文：** `403 PASSWORD_CHANGE_REQUIRED`（含 `POST /auth/refresh` 与全部业务接口）
- **文档现状：** 第 3.1 / 3.5 节与 `auth-and-permissions.md` §3.2：其余接口（含 `POST /auth/refresh` 与全部业务接口）一律该错误码。

### 9. 强制改密期间允许的接口 — 一致

- **规则原文：** `POST /auth/change-password`、`POST /auth/logout`、`GET /users/me`，按各接口正常处理
- **文档现状：** 白名单相同；改密成功后清除 `mustChangePassword`，作废其它会话并重签当前会话。

### 10. 管理员重置密码 — 一致

- **规则原文：** `POST /admin/users/:id/reset-password`；临时密码只在该次响应中返回一次，并作废该账号全部会话
- **文档现状：** 第 16 节同路径；临时密码不写日志；`must_change_password = true`；作废全部会话（所有端、所有 `client_type`）。规则未写的禁止日志、强制改密标志为文档补充，不冲突。

### 11. 未任教管理员访问前台教师队列 — 一致

- **规则原文：** `GET /teacher/queue` → `403 FORBIDDEN`
- **文档现状：** `GET /api/v1/teacher/queue`，管理员一律 `403 FORBIDDEN`，不返回空列表。全站队列走 `GET /admin/question-queue`。

---

## 二、已确认条文中与接口相关、未单列入上表的条目

下列在 v0.3.2 / v0.3.3 原为「待用户复核」，v1.0 已全部确认。文档口径与规则一致，本轮只把状态改为已确认，不改接口。

| 条文 | 结果 | 文档位置 |
| --- | --- | --- |
| 采纳后提问者仍可改正文，记录 `editedAt`，无编辑历史 | 一致 | `api.md` 第 6.3 节 |
| MVP 无自助找回；登录页文案「忘记密码请联系管理员重置」 | 一致 | `api.md` 第 3.5、17 节 |
| 匿名仅学生；老师提交拒绝 | 一致（同上表第 6 条） | 第 6.2、4.5 节 |
| 规则 13：管理员只走 `/admin`；`GET /teacher/queue` 对管理员 403 | 一致（同上表第 11 条） | 第 15.1、16 节 |
| 管理员不能任教；全局角色唯一 | 一致（同上表第 1–3 条） | 第 5.2、5.6、16 节 |
| 「恢复成员」替代再次批准 / 重新邀请 | 一致（同上表第 4、5 条） | 第 5.5 节 |
| 无服务端草稿；本地草稿按用户 ID 隔离，登出清除；关闭标签或刷新但不登出可恢复；提交成功后清除；追问不做本地草稿 | 一致 | 第 17 节第 7 条；`tech-stack.md` |
| 高峰 300 人在线；5xx < 0.1% / 5 分钟（建议目标，非实测） | 一致 | 第 1.4 节；`tech-stack.md` |
| 代码外（含公式内）的外链图片整单拒绝，只有代码豁免 | 一致（同上表第 7 条） | 第 6.5 节 |
| 班级筛选：不传或 `all` 为全部；具体班不含未分班；`none` / `unassigned` 仅未分班；置顶同一口径 | 一致（规则写「未分班」筛选项，文档用 `none` 与 `unassigned` 同义，属等价取值） | 第 6.0 节 |
| 邀请码字符集 `ABCDEFGHJKMNPQRSTUVWXYZ23456789`，≥10 位，存大写，比对不敏感 | 一致 | 第 1.3、5.3 节 |
| 搜索以大小写不敏感子串匹配验收，不规定中文分词器 | 一致 | 搜索节；规则 8 对照表 |
| 一门课同一时刻只属一个班级；调班 | 一致 | 第 5.5 节 `PATCH /courses/:id/members/:userId` |
| 响应式 Web 为 P0；小程序在网页版之后；接口客户端无关 | 一致 | 第 2、17 节；`tech-stack.md` |
| 部署方式（自托管或统一云端） | **未定**（v1.0 仍列入「暂不考虑」，本阶段不做决定） | `tech-stack.md` 部署备注 |

---

## 三、本轮文档改动（相对 v0.3.3）

1. 全部现行文档版本升为 v1.0；判定依据改为 `prd-rules-v1.0.md`。
2. 原「待用户复核 / 暂定」产品决定，凡与 v1.0 一致的，改为**已确认**。未发现与 v1.0 冲突而需要改接口行为的条目。
3. 部署方式保持**未定**。
4. 新建本对照文件；`api.md` 增加变更记录 v1.0，并指向本文件。
5. 历史文件 `prd-rules-v0.3.3-alignment.md`、`review-response-v1.md` 仅加注，不改写意见原文。

路径、方法、稳定错误码相对 v0.3.3 **无变更**。

---

## 三（续）、v1.0.2 文档改动

对照 PRD v1.0.2（补明后台编辑课程路径，业务规则不变）：

1. `api.md` 第 16 节新增 `PATCH /admin/courses/:id`（仅管理员；请求字段与前台 `PATCH /courses/:id` 相同；归档后只读；课程描述适用外链图片整单拒绝）。
2. `api.md` 第 5.2 节与 `auth-and-permissions.md` 写明管理员改课程走该后台路径。
3. 上表第 7 条补入课程描述相关路径，与规则表一致。

---

## 三（续）、v1.0.3 文档改动

对照 PRD v1.0.3（补明 `PATCH /admin/courses/:id` 的越权与失败错误码，业务规则不变）：

1. `api.md` 第 16 节与第 5.2 节写入未登录 `401`、非管理员 `404`、已归档其它修改 `409 INVALID_STATE`（规则第 15 条第 8 款放行单独 `status: active`）、名称不合法 `400 VALIDATION_ERROR`；外链图片错误码保持 `400 EXTERNAL_IMAGE_NOT_ALLOWED`。
2. `auth-and-permissions.md` 同步上述失败分支。
3. 上表增加第 2.1 条。

---

## 三（续）、v1.0.4 / v1.0.5 文档改动

对照 PRD v1.0.4（账号与会话口径补明）与 v1.0.5（refresh 宽限边界、复用响应、登录文案、注册限流回写）。文末「接口路径与错误码」表本两版无条目变化，下列均为账号与会话接口的口径对照：

| PRD 条文 | 文档落点 | 状态 |
| --- | --- | --- |
| v1.0.4 §1 / v1.0.5 §1 注册：保留 `409 EMAIL_TAKEN`；只计失败注册，每 IP 每小时 20 次，第 21 次起 `429`，成功不计数 | `api.md` 1.4、3.1；`auth-and-permissions.md` 3.3 | 一致（全文已无旧的「每小时 5 次」） |
| v1.0.4 §2 非管理员访问 `/admin/*`：未登录 401，已登录老师 / 学生 404 | `api.md` 第 16 节；`auth-and-permissions.md` 3.3 | 一致（原「404/403」已改） |
| v1.0.4 §3 改密：原密码错 `400`（`oldPassword`），15 分钟 5 次后 `429`；新旧相同 `400`（`newPassword`） | `api.md` 3.5、1.4 | 一致 |
| v1.0.4 §4 登出幂等 `204`，CSRF 校验照常 | `api.md` 3.4 | 一致 |
| v1.0.4 §5 / v1.0.5 §2 refresh 10 秒宽限，边界 ≤ 10.000 秒含 10 秒返回 `409 REFRESH_SUPERSEDED`，> 10 秒复用 | `api.md` 1.2（错误码总表新增行）、2.1、2.5、3.3；`auth-and-permissions.md` 3.1；`database.md` 3.2 | 一致 |
| v1.0.5 §3 复用：本次 `401 INVALID_REFRESH_TOKEN`，吊销该用户全部会话，各端 access 立即 401，Web 清 Cookie | `api.md` 1.2、3.3 | 一致 |
| v1.0.4 §6 时间统一 UTC `Z` | `api.md` 全文示例已由 `+08:00` 改为 `Z`；1.1 / 17 节写明 | 一致 |
| v1.0.4 §7 / v1.0.5 §4 登录失败（含邮箱格式错）统一 `401 INVALID_CREDENTIALS`「账号或密码错误」并计入限流 | `api.md` 3.2、1.4 | 一致（未采用草稿里的「邮箱或密码错误」） |
| v1.0.4 §8 三处更严实现：access 立即失效；Web login / register 非白名单 Origin → `403 CSRF_REJECTED`；`refresh_tokens.family_id` / `revoked_reason` | `api.md` 2.9；`database.md` 3.2；`auth-and-permissions.md` 3.2、3.3 | 一致 |

---

## 三（续二）、v1.0.6 / v1.0.7 文档改动

对照 PRD v1.0.6（课程模块缺口）与 v1.0.7（代码豁免口径与公式不豁免、归档路径、附件归属错误码、回答 / 追问隐藏恢复接口）。路径相对于 `/api/v1`。

| PRD 条文 | 文档落点 | 状态 |
| --- | --- | --- |
| v1.0.6 §1 无效邀请码一律 `400 INVITE_CODE_INVALID`「邀请码无效或已过期」，计入加入失败限流（第 6 次起 `429 RATE_LIMITED`）；`MEMBER_REMOVED` / `ALREADY_MEMBER` 不变 | `api.md` 1.2（错误码表）、1.4、5.3 | 一致（实现已由 `404` 改为 `400`） |
| v1.0.6 §2 仅 `active` 课程可凭码加入 | `api.md` 5.3 | 一致 |
| v1.0.6 §3 / v1.0.7 §4 归档只读边界与放行清单、`409 INVALID_STATE` 路径清单 | `api.md` 5.7、1.2 | 一致（问答类路径标注「随问答模块实现」） |
| v1.0.6 §4 `includeRemoved=true`：非成员 404、学生 403 | `api.md` 5.5 | 一致（更正此前「一律 403」） |
| v1.0.6 §5 / v1.0.7 §2 后台 `DELETE /admin/courses/:id`、`DELETE /admin/courses/:id/teachers/:userId`（目标是负责人 `409 INVALID_STATE`） | `api.md` 第 16 节 | 一致（已补入） |
| v1.0.6 §6 转让 / 负责人 / 班级 / 调班错误码 | `api.md` 5.4、5.5、5.6 | 一致 |
| v1.0.6 §7 描述 10000、学期 32、`studentCount` / `memberCount` | `api.md` 5.2 | 一致 |
| v1.0.6 §8 / v1.0.7 §5 `attachment://` 归属校验失败 `400 ATTACHMENT_INVALID`，随附件模块上线 | `api.md` 1.2、6.5 | 一致（后端暂未实现，此前只校验协议） |
| v1.0.6 §9 / v1.0.7 §1、§10、§11、§12 外链图片校验只豁免代码；公式内同样校验（撤销原 §7）；被禁标签含 `<image>`，按标签名边界；CommonMark + GFM + remark-math 判定；KaTeX `trust: false` 前提 | `api.md` 6.5；`auth-and-permissions.md` XSS 节 | 一致 |
| v1.0.7 §3 规则表第 11 节与文末接口表措辞 | 本表「规则 11」行；`api.md` 对照表 | 一致 |
| v1.0.7 §14 公式内宁严勿松、优先于代码豁免；引用式图片（完整 / 折叠 / 快捷，不论有无定义）一律拒绝，只豁免不在公式内的代码 | `api.md` 6.5、变更记录 v1.0.7 第 14 条 | 一致（转义写法取舍待确认，README 文档问题 10） |
| v1.0.7 §9、§10 问答前 5 点裁定（老师 DELETE 即软删；unhide / restore 各清各的、后台 restore 一次清两个；幂等只动自己的状态；`commentCount` 新口径；问题隐藏 / 软删后的操作权限）与 `includeDeleted`、老师可 `GET` 已软删问题 | `api.md` 6.1、6.3、6.4、7、7.2、8、8.1、16 | 一致 |
| v1.0.7 §6、§8 `POST /answers/:id/hide\|unhide\|restore`、`POST /comments/:id/hide\|unhide\|restore`；未登录 401、未任教管理员 404；恢复后保持未采纳；`answerCount` / `commentCount` 只计未隐藏未软删 | `api.md` 7.2、8.1、第 6 节热度分；`database.md` 问题表计数行 | 一致（随问答模块实现，当前仅文档） |

---

## 四、结论

接口路径与错误码表与 `api.md` **完全一致**（含 v1.0.3 的 `PATCH /admin/courses/:id` 越权与失败错误码），可以按本版文档实现。实现时把 `database.md` 第 6、7 节部分唯一索引写入同一份迁移，不能只靠 Prisma 全列唯一。部署方式仍未定，实现阶段不绑定托管方案。
