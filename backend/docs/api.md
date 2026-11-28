# REST 接口文档（v1.0.7）

所有接口统一前缀 **`/api/v1`**，认证也不例外，例如：

- `POST /api/v1/auth/login`
- `POST /api/v1/auth/refresh`
- `POST /api/v1/auth/logout`

下文路径若写成 `/auth/login`，均指这一前缀下的完整路径。JSON、UTF-8。Web 生产部署由**前端同域反代**（如把 `/api/v1` 反代到 API 进程），浏览器视为同源；refresh Cookie 的 `Path=/api/v1/auth`，只随认证接口发送。

判定依据：`/workspace/dayi-qa/prd-rules-v1.0.md`（v1.0.7，定稿，已确认）及已拍板的前端约定。冲突处以 PRD 为准，见变更记录。与规则文末「接口路径与错误码」的逐条对照见 `docs/prd-rules-v1.0-alignment.md`。

管理后台接口前缀：`/api/v1/admin`。一个账号只有一个全局角色；**管理员不能被加为课程负责人或共同授课老师**，前台一律按非本课成员处理（规则 13），全站队列与汇总走管理后台，见第 15、16 节。

---

## 变更记录 v0.3

相对设计稿 v0.1 / 未完成的 v0.2 稿，本版按 PRD v0.3 定稿重写，并并入多客户端鉴权。

**保留的前端 v0.2 决定（与 PRD 无冲突）：**

- 课程下 `classes` 及班级 CRUD / `classId` 筛选；班级只做筛选，课内内容共享。
- `GET /users/me/questions`、`GET /users/me/answers`（仅仍是成员的课程）。
- `GET /teacher/queue`（任教课程中的未解决问题）。
- `GET /questions` 跨课程问题流，`sort=latest|hot|unsolved`；`/search` 仍要求 `q` 非空。
- Web 端 access token 只存内存，业务请求带 `Authorization: Bearer`；refresh 用 HttpOnly Cookie。
- 附件 Markdown 存 `attachment://<id>`，详情下发短时签名 GET URL。

**按 PRD 调整、覆盖原假设的要点（冲突已按 PRD 处理）：**

| 原设计 / v0.2 假设 | v0.3（以 PRD 为准） |
| --- | --- |
| 课内角色 `teacher` / `assistant` | 改为**课程负责人** + **共同授课老师**；日常教学权限相同，但共同授课老师不能添加/移除共同授课老师、不能删除或归档课程、不能转让负责权 |
| 加课码长期有效、被移除后可否自行再加入未写清 | 邀请码默认 7 天、可设定有效期、可重置（旧码作废）；失败限流；被老师移除的学生不能凭邀请码自行加入，须由老师在成员管理中「恢复成员」（不发邮件、不用邀请码）；主动退出可用**当前有效**邀请码再加入 |
| `GET /teacher/stats` 课程统计 | **与规则 13 冲突**：老师 MVP 没有课程级统计。本接口降为**迭代 3 预留**，不在 MVP 交付 |
| refresh 有效期 14 天 | **会话 7 天**（refresh TTL = 7 天）；允许多端；登出只结束当前端；**改密（含首次强制改密）作废其他端全部会话** |
| 上传允许 PDF、单文件 10 MB | **仅 JPG/PNG/WebP/GIF**，单张 **5 MB**，单篇最多 **9 张**，禁止 SVG；服务端硬限制 |
| 老师/助教可改学生问题正文 | **老师不能改写学生的提问或回答正文**（规则 14） |
| 评论发表 30 分钟后不可改 | **无固定时限**；但已被采纳的回答正文锁定，作者也不得自行编辑或软删 |
| 搜索可搜回答正文 | MVP 只搜**问题标题和正文**，不搜回答、评论、作者名 |
| 业务接口可能附带 Cookie | **业务接口只认 Bearer access，不读 Cookie**；Web CSRF 只打在 refresh/logout 上；为小程序预留请求体 refresh 模式 |

**本轮前端细节拍板（已写入下文）：**

1. 全部接口（含 login / refresh / logout）走 `/api/v1`；refresh Cookie `Path=/api/v1/auth`；前端同域反代。
2. `login` 与 `refresh` 的响应体都带 `user`，字段与 `GET /users/me` 相同。
3. `GET /search` 支持 `courseId`、`classId` 过滤（不得越出调用者权限范围）。
4. 列表与搜索的 `tag` 参数传**标签 id**（不是名称或 slug）。
5. 前端希望全局管理员调用 `GET /teacher/queue`、`GET /teacher/stats` 即返回全部课程（可用 `courseId` 缩小）。**以 PRD 规则 13 为准：** 未任教管理员不能在前台浏览课程内容；老师 MVP 没有课程级统计；全站数据只在管理后台。因此管理员的全量待办与汇总放在 `/admin/*`，不在前台 `/teacher/*` 放开；差异见第 15 节。
6. `solvedRate` 为 **0–1 的小数**（如 `0.75` 表示 75%；没有问题时为 `0`）。
7. `POST /uploads/:id/complete` 请求体为 `{}`，服务端对对象存储做 `HEAD` 校验大小与类型；`GET /attachments/:id/url` 返回 `{ url, expiresAt }`；问题、回答、评论的响应都带 `attachments`。

8. 未任教的管理员调用前台 `GET /api/v1/teacher/queue` 一律返回 `403 FORBIDDEN`，不再使用空列表。

另：密码 8–64 位且含字母和数字；昵称 2–20 字；课程名 2–60 字；班级名 1–40 字；标题 5–80 字；问题/回答正文 10,000 字；追问 2,000 字——全部服务端硬校验。采纳并发用行锁 + 条件更新，后写覆盖，最终唯一。预留 `POST /auth/wechat` 与 `users.wechat_openid/unionid`，MVP 不实现。

---

## 变更记录 v0.3.1

相对 v0.3，按产品经理决定修订如下：

1. **已采纳后仍可改题干：** 问题被采纳后，提问者仍可修改标题与正文，服务端写入 `editedAt`；接口返回该字段，前台显示「已编辑」。MVP **不**保留编辑历史。仍不能删除已有被采纳答案的问题，也不能编辑或删除被采纳的回答。
2. **MVP 不做自助找回密码：** 由管理员调用 `POST /admin/users/:id/reset-password`，服务端生成临时密码，**只在该次响应中返回一次**，禁止写入日志。将 `users.must_change_password` 置为 `true`，并作废该账号**全部**会话。用户用临时密码登录后，除 `POST /auth/change-password`、`POST /auth/logout`、`GET /users/me` 外，其它接口（含 `POST /auth/refresh`）返回 `403 PASSWORD_CHANGE_REQUIRED`。邮箱找回放到迭代 2。
3. **仅学生可匿名提问：** 课内老师（课程负责人、共同授课老师）提交 `isAnonymous: true`（或 `anonymous: true`）时，服务端拒绝，错误码 `403 ANONYMOUS_NOT_ALLOWED`。
4. **规则 13 不变：** 管理员前台隔离与 `/admin/*` 分工保持不变；管理员调用前台 `GET /api/v1/teacher/queue` 一律 `403 FORBIDDEN`。因管理员不能任教，不再写「若管理员同时任教」的分支。
5. **全局角色唯一，管理员不能任教：** 一个账号只有一个全局角色。不能把管理员加为课程负责人或共同授课老师（含创建课程时指定、转让、添加共同授课），错误码 `403 ADMIN_CANNOT_BE_COURSE_TEACHER`。文档中「未任教管理员」一律简化为「管理员」。
6. **「再次批准」与「重新邀请」合并为「恢复成员」：** `POST /courses/:id/members/:userId/restore`，老师将已移除的学生直接恢复为在籍成员，无需邮件或邀请码。废除 `…/approve` 及待审批设计。被移除学生再用邀请码自行加入仍拒绝，错误码 `403 MEMBER_REMOVED`（不再使用 `JOIN_REQUIRES_APPROVAL`）。主动退出的学生仍可用当前有效邀请码加入。
7. **Markdown 不允许外链图片：** 只允许 `attachment://<id>` 引用本站已上传图片。保存时由服务端校验，外链图片（含 `data:` 与裸 HTML `<img>`）一律 **拒绝**，错误码 `400 EXTERNAL_IMAGE_NOT_ALLOWED`，便于前端提示。所引 `attachmentId` 必须属于当前用户、同一课程、且附件状态为 `complete` 或 `ready`（即已完成上传：调用 `POST /uploads/:id/complete` 后库内状态为 `ready`；已挂到本条内容的 `attached` 亦可），口径同第 6.5 节与变更记录 v1.0.7 第 12 条。普通文字链接保留，仅 `http`/`https`，渲染时加 `rel="noopener nofollow"`。
8. **`classId` 筛选约定：** 问题列表、`GET /search`、`GET /teacher/queue`、`GET /admin/question-queue`：传入具体班级 id 时**不含**未分班问题；传 `classId=none` 只返回未分班（`class_id` 为空）的问题；**不传**该参数则返回全部（含已分班与未分班）。

---

## 变更记录 v0.3.2

对照验收意见与 PRD v0.3.2 收口：

1. **阻塞（管理员前台开课）：** 再次核对并写死：前台 `POST /courses` **仅**全局 `teacher` 可调用；管理员调用返回 `403 FORBIDDEN`，不能成为负责人。管理员只能 `POST /admin/courses`，且必须指定一位全局角色为 `teacher` 的 `ownerId`。权限矩阵、对照表、第 5.2 / 16 节已与此一致。
2. **采纳唯一约束 SQL：** 仍用 `questions.accepted_answer_id`；在 `database.md` 第 6 节给出部分唯一索引及 `FOR UPDATE` + 后写覆盖的具体 SQL。
3. **邀请码字符集**与产品对齐：`ABCDEFGHJKMNPQRSTUVWXYZ23456789`，至少 10 位，存储大写，比对不区分大小写。见 1.3、5.3。
4. **非功能目标**写入 1.4：高峰同时在线 300 人；列表/详情中位数 < 200 ms、P95 < 500 ms，搜索 P95 < 1 s；5 分钟窗口 5xx 错误率 < 0.1%（不含 4xx 与计划内维护）。均为建议目标，非实测。
5. **一门课同一时刻只属于一个班级：** `course_members` 仅一列可空 `class_id`。调班接口为已有的 `PATCH /courses/:id/members/:userId`（请求 `{ "classId" }` 或 `null`）。见 5.5 与 `database.md`。
6. **强制改密期间 `POST /auth/refresh` 仍为 `403 PASSWORD_CHANGE_REQUIRED`，不变。**
7. 班级筛选别名：`classId=none` 与 `unassigned` 同义；不传或 `all` 表示全部。置顶与课程问题列表采用同一口径（第 6.0 节）。
8. 登录页文案：「忘记密码请联系管理员重置」（无自助找回接口）。MVP **无服务端草稿**接口（第 17 节）；搜索 MVP 以大小写不敏感的**子串**匹配验收，不规定中文分词器。
9. 响应式 Web 为 P0（须在常见手机宽度验收）；接口与鉴权不绑定浏览器，供网页版完成后再做的小程序复用。

---

## 变更记录 v0.3.3

对照复验意见与 PRD v0.3.3：

1. **改口：** 文首 v0.3 对照表及现行描述一律改为「恢复成员」。被老师移除的学生不能凭邀请码自行加入，须由老师在成员管理中「恢复成员」（`POST /courses/:id/members/:userId/restore`，不发邮件、不用邀请码）。现行文档不再把「再次批准」「重新邀请」或 `…/approve` 当作有效接口。
2. 与 PRD 文末「接口路径与错误码」逐条核对；前台 `POST /courses/:id/owner/transfer` 若目标为管理员，明确返回 `403 ADMIN_CANNOT_BE_COURSE_TEACHER`（与后台转让一致）。
3. 外链图片维持整单拒绝：`400 EXTERNAL_IMAGE_NOT_ALLOWED`，不允许剥离后保存。
4. 强制改密期间白名单仍为 `POST /auth/change-password`、`POST /auth/logout`、`GET /users/me`；其余接口（含 `POST /auth/refresh` 与全部业务接口）一律 `403 PASSWORD_CHANGE_REQUIRED`。
5. 本地草稿（仅前端）：按当前登录用户 ID 隔离；登出时清除本机上该用户的草稿；关闭标签或刷新但不登出时仍可恢复；提交成功后仍清除。追问不做本地草稿。后端仍无草稿接口。

---

## 变更记录 v1.0

对照 PRD v1.0 定稿（`/workspace/dayi-qa/prd-rules-v1.0.md`）：

1. 判定依据改为 PRD v1.0。原 v0.3.2 / v0.3.3 中「产品经理决定，待用户复核」的条文，用户已全部接受，现行文档一律视为**已确认**（不再写「待用户复核」「暂定」）。
2. 文末「接口路径与错误码」现为已确认的测试判定依据，已逐条核对；路径、方法、错误码与行为与 v0.3.3 收口后的 `api.md` 一致，本轮无接口变更。对照见 `docs/prd-rules-v1.0-alignment.md`。
3. 部署方式按 v1.0 仍列入「暂不考虑」，本阶段**未定**（学校自托管或统一云端不做决定），见 `tech-stack.md`。
4. 新增查询参数：`GET /courses/:id/members?includeRemoved=true`。仅课程负责人或共同授课老师可用，用于在成员管理中列出被老师移除的学生以便「恢复成员」。主动退出的学生不出现在此列表中。条目增加 `status`、`removalKind`、`deletedAt`。见第 5.5 节。
5. `POST /courses/:id/teachers` 与 `POST /admin/courses/:id/teachers` 请求体改为 `{ "userId" }` 或 `{ "email" }` 二选一（前台添加表单用邮箱）。邮箱按小写精确匹配。找不到或目标不是已开通的全局老师时统一 `404 USER_NOT_FOUND`（不区分「学生存在」与「不存在」）；目标是管理员：`403 ADMIN_CANNOT_BE_COURSE_TEACHER`；已是本课共同授课或负责人：`409 CONFLICT`。见第 5.6、16 节。
6. 写明 `POST /courses/:id/members/:userId/restore` 的越权错误码（与规则表 v1.0.1 一致）：未登录 `401 UNAUTHORIZED`；已登录但不是本课负责人或共同授课老师（含本课学生、非本课老师、未任教管理员走前台）`404 NOT_FOUND`，成员关系不变，避免探测课程或该成员是否存在。目标不是「被移除」状态时，本课老师调用仍为 `409 INVALID_STATE`。见第 5.5 节。


---

## 变更记录 v1.0.2

对照 PRD v1.0.2（补明后台编辑课程路径，业务规则不变）：

1. 第 16 节新增 `PATCH /admin/courses/:id`。权限仅管理员。请求字段与前台 `PATCH /courses/:id` 相同：可含 `name`、`description`、`term`、`status`（`draft` / `active` / `archived`）。归档后只读。课程描述同样适用第 6.5 节外链图片禁则，含外链图片、`data:` 图片或裸 HTML `<img>` 时整单拒绝，错误码 `400 EXTERNAL_IMAGE_NOT_ALLOWED`。
2. 第 5.2 节前台 `PATCH /courses/:id` 写明管理员改课程走 `PATCH /admin/courses/:id`。

---

## 变更记录 v1.0.3

对照 PRD v1.0.3（补明 `PATCH /admin/courses/:id` 的越权与失败错误码，业务规则不变）：

1. 第 16 节 `PATCH /admin/courses/:id` 写明失败分支：未登录 `401 UNAUTHORIZED`；已登录但不是管理员（老师或学生，即使是该课负责人）`404 NOT_FOUND`，课程数据不变，老师改课程走前台 `PATCH /courses/:id`；课程归档后修改受只读限制（历史约定；规则第 15 条第 8 款已放行单独 `status: active`，现行规则见 §5.2），其它写入 `409 INVALID_STATE`、数据不变；名称不合法（不足 2 字、仅空格、超过 60 字）`400 VALIDATION_ERROR`，数据不变；描述含外链图片、`data:` 图片或裸 HTML `<img>` 仍为 `400 EXTERNAL_IMAGE_NOT_ALLOWED`。
2. 第 5.2 节前台 `PATCH /courses/:id` 同样写明归档后其它修改 `409 INVALID_STATE`（取消归档例外见规则第 15 条第 8 款、§5.2）、名称不合法 `400 VALIDATION_ERROR`，数据均不变。

---

## 变更记录 v1.0.4

对照 PRD v1.0.4（账号与会话口径补明，产品经理决定；相对 v1.0.3 的实现反馈）。路径均相对于 `/api/v1`：

1. **注册限流**：保留 `409 EMAIL_TAKEN`。限流只计**失败**的注册请求（含 `EMAIL_TAKEN` 与参数校验失败），每 IP 每小时 20 次，超出 `429 RATE_LIMITED`；成功注册不计数。邮件验证注册放入迭代 2。见第 1.4、3.1 节。
2. **非管理员访问 `/admin/*`**：未登录 `401 UNAUTHORIZED`；已登录的老师或学生一律 `404 NOT_FOUND`（不用 403）。第 16 节原「404/403」已改。
3. **改密**：原密码错误 `400 VALIDATION_ERROR`（`details[0].field = "oldPassword"`），同一用户 15 分钟内失败 5 次后 `429 RATE_LIMITED`；新密码与原密码相同 `400 VALIDATION_ERROR`（`field = "newPassword"`）。见第 3.5 节。
4. **登出**：refresh 无效、已吊销或缺失仍幂等 `204`；Web 的 Origin 与 `X-Requested-With` 校验照常，失败 `403 CSRF_REJECTED`。见第 3.4 节。
5. **refresh 并发宽限 10 秒**与 `409 REFRESH_SUPERSEDED`（错误码总表新增一行）。见第 2.1、3.3 节。
6. **时间格式**：接口统一输出 UTC 的 ISO 8601（`...Z`），全文 `+08:00` 示例已改为 `Z`；前端按浏览器本地时区显示。
7. **登录邮箱格式不合法**：不单独报格式错，与其他失败一样 `401 INVALID_CREDENTIALS`「账号或密码错误」，并计入登录限流。见第 3.2 节。
8. **认可三处比最初文档更严的实现**（第 2.9 节）：登出、改密、管理员重置、复用检测后对应会话的 access 立即 `401`；Web 模式 login / register 带非白名单 `Origin` 返回 `403 CSRF_REJECTED`；`refresh_tokens` 新增 `family_id`、`revoked_reason`（见 `database.md` 3.2）。

---

## 变更记录 v1.0.5

对照 PRD v1.0.5（应测试用例 v2.4 缺口，不改变 v1.0.4 业务口径）：

1. **注册限流回写**：第 1.4 节限流表与 PRD 第 15 节统一为「只计失败注册（含 `EMAIL_TAKEN` 与校验失败）、每 IP 每小时 20 次、第 21 次起 `429 RATE_LIMITED`、成功注册不计数」。全文已无「每小时最多 5 次」的旧写法。
2. **宽限边界**：自该 refresh 被旋转的服务端记录时间起，经过时间 **≤ 10.000 秒（含正好 10 秒）** 返回 `409 REFRESH_SUPERSEDED`、不吊销；**> 10 秒**按复用处理。
3. **复用响应**：宽限外再次使用已旋转的 refresh，本次返回 `401 INVALID_REFRESH_TOKEN`（与无效 / 过期 / 已吊销同一错误码，不单独暴露「检测到复用」），同时吊销该用户**全部**会话，各端 access 立即 `401`；Web 响应同时清空 refresh Cookie。
4. **登录失败文案**统一为「账号或密码错误」（`401 INVALID_CREDENTIALS`），邮箱格式错也返回它并计入限流（覆盖 v1.0.4 草稿里的「邮箱或密码错误」）。冷却中仍为 `429 RATE_LIMITED`「尝试次数过多，请稍后再试」。

---

## 变更记录 v1.0.6

对照 PRD v1.0.6（后端课程模块实现时提出的文档缺口，产品经理决定）。路径相对于 `/api/v1`：

1. **无效邀请码**：加入失败（码不存在、已重置作废、已过期、课程为草稿 / 已归档 / 已删除）一律 `400 INVITE_CODE_INVALID`，文案「邀请码无效或已过期」，不区分原因（不再用 `404`）；计入加入失败限流（15 分钟 5 次，**第 6 次起 `429 RATE_LIMITED`**）。`403 MEMBER_REMOVED`、`409 ALREADY_MEMBER` 不变。错误码总表新增 `INVITE_CODE_INVALID`。见第 1.2、1.4、5.3 节。
2. **只有 `active` 课程可凭码加入**；新建课程默认 `draft`，老师须先发布。见第 5.3 节。
3. **归档只读的边界**：仍放行学生退出、老师移除学生、增删共同授课老师、转让负责人、删除课程；其余写操作一律 `409 INVALID_STATE`。完整清单见第 5.7 节。
4. **`includeRemoved=true`**：非本课成员 `404 NOT_FOUND`，本课学生 `403 FORBIDDEN`，负责人与共同授课老师可用（更正此前「一律 403」的写法）。见第 5.5 节。
5. **后台路径补入第 16 节**：`DELETE /admin/courses/:id`（仅管理员，软删，`204`）、`DELETE /admin/courses/:id/teachers/:userId`（仅管理员，`204`；目标是负责人 `409 INVALID_STATE`，须先转让）。
6. **补明错误码**：负责人被移除、退出或经 teachers 接口被移除 `409 INVALID_STATE`；转让目标不是本课共同授课老师 `409 INVALID_STATE`，目标不存在或不是全局老师 `404 USER_NOT_FOUND`；班级不存在或不属于本课 `400 VALIDATION_ERROR`；班级重名 `409 CONFLICT`；调班目标是老师 `409 INVALID_STATE`。见第 5.4、5.5、5.6 节。
7. **长度与字段**：课程描述上限 10000 字、学期上限 32 字，超出 `400 VALIDATION_ERROR`；课程详情人数字段 `studentCount`（在籍学生数）与 `memberCount`（在籍学生 + 老师）。见第 5.2 节。
8. **`attachment://` 归属校验**已随附件模块实现（存在、未删除、`ready` 或已挂在本条内容上、上传者是当前用户、课程一致），失败一律 `400 ATTACHMENT_INVALID`。见第 6.5 节。
9. **外链图片校验豁免代码**：围栏代码块与行内代码内的内容不参与外链图片、`data:` 图片与裸 `<img>` 校验，适用于所有 Markdown 字段；代码外仍整单拒绝。见第 6.5 节。
10. 登录冷却写全为 `429 RATE_LIMITED`（第 3.2 节、v1.0.5 变更记录第 4 条同）。

---

## 变更记录 v1.0.7

对照 PRD v1.0.7（测试评审 v1.0.6 时提出的缺口，产品经理决定）。**编号约定：本节的 1–16 是「变更记录项」，一律称「本记录第 N 项」；PRD 规则表的编号一律写「规则第 N 条」（例如本记录第 15 项是 `details.reason`，规则第 15 条是问答模块实现裁定，二者无关）。**

1. **「代码」的判定口径**：以 CommonMark + GFM 的解析结果为准——``` 围栏、`~~~` 围栏、缩进代码块（4 空格或 Tab）、行内代码都豁免；**未闭合的围栏延续到文末**，整段都算代码，同样豁免。后端与前端使用同一套解析语义；后端为 `unified 11.0.5` + `remark-parse 11.0.0` + `remark-gfm 4.0.1` + `remark-math 6.0.0`（精确版本、默认配置，与前端同版本）。见第 6.5 节。
2. 第 16 节指本文的「管理后台」，不是 PRD 规则表。
3. 规则表第 11 节与文末接口表中「外链图片整单拒绝」改为「代码外（含公式内）的外链图片整单拒绝，只有代码内豁免」（公式豁免已由本记录第 11 项撤销）。
4. **归档 `409 INVALID_STATE` 适用的接口路径**逐条写入第 5.7 节（问答类路径标注「随问答模块实现」）。
5. **`400 ATTACHMENT_INVALID`**：`attachment://` 归属校验失败（附件不存在、不是本人上传、属于其他课程、已删除）一律此码，不区分原因，整单拒绝；写入错误码总表与第 6.5 节，**附件模块已实现**。
6. **回答、追问的前台隐藏 / 取消隐藏 / 恢复**：`POST /answers/:id/hide|unhide|restore`、`POST /comments/:id/hide|unhide|restore`。权限本课负责人或共同授课老师（非成员 `404`、本课学生 `403`），成功 `200`，归档 `409 INVALID_STATE`，隐藏已采纳回答自动取消采纳，重复操作幂等 `200`。见第 7.2、8.1 节；**问答模块已实现**。
7. **公式豁免已撤销（见本记录第 11 项）**：v1.0.7 初版曾规定 `$…$`、`$$…$$` 与代码一样豁免，后被本记录第 11 项撤销，只有代码豁免。
8. **回答 / 追问 hide / unhide / restore 的补充**：未登录 `401`，未任教的管理员 `404`；已采纳回答被隐藏或软删后自动取消采纳，**恢复后保持未采纳**；问题的 `answerCount`、`commentCount`（含热度分）只统计未隐藏且未软删的内容，所有查看者数字相同，隐藏 / 软删减一、取消隐藏 / 恢复加一，重复操作不重复计数。见第 7.2、8.1、6 节。
9. **问答模块前的 5 点裁定**：① 老师调用 `DELETE /answers/:id`、`DELETE /comments/:id` 就是软删（第 7、8 节）；② 隐藏与软删是两个独立状态：前台 `unhide` 只清隐藏、`restore` 只清软删，后台 `/admin/*/restore` 一次清除两者（第 7.2、8.1、16 节）；③ 对不处于对应状态的内容操作（已软删再 `hide`、未软删 `restore`、未隐藏 `unhide`）一律幂等 `200`，只设置或清除自己的那个状态，计数不重复变动（第 7.2）；**此条只适用于回答和追问，问题已软删时 `hide` / `unhide` 为 `404`，见本记录第 16 项**；④ 问题 `commentCount` = 问题下直属追问 + 回答下追问，只计「追问自身及所属回答都未隐藏、未软删」的，回答被隐藏 / 软删 / 恢复时同步调整，回答自身的 `commentCount` 只计其下追问（第 7.2、8.1、6 节）；⑤ 问题被隐藏后，只有作者与本课老师能看到并继续回答、追问、点赞、采纳，其他学生 `404`；问题被软删后，前台除本课老师恢复外任何写操作一律 `404`（第 6.3、6.4 节）。
10. **老师查看已软删内容**：问题列表（`GET /courses/:courseId/questions`）、回答列表、追问列表支持 `includeDeleted=true`，仅本课负责人 / 共同授课老师可用（非成员 `404`，本课学生 `403`，未登录 `401`，未任教管理员按非成员 `404`）；软删项带 `deletedAt`、正文照常返回；该参数不影响计数。本课老师可用 `GET /questions/:id` 打开已软删的问题（带 `deletedAt`），其他人仍 `404`。Markdown 中 HTML 标签按标签名边界判定（`<sourced>` 不算 `<source>`），前后端统一（第 6.3、6.5、7、8 节）。
11. **撤销公式豁免**：只有代码豁免；公式节点内的文本照常校验，口径见第 6.5 节三条。货币写法 `$5` 不受影响。前端 KaTeX 保持 `trust: false`。
12. **api.md 中比规则更细的口径补进规则**：代码外被禁的 HTML 标签共 5 个——`<img>`、`<picture>`、`<source>`、`<svg>`、`<image>`，按标签名边界判定（`<sourced>`、`<imagex>` 不算）；未闭合的块级公式延续到文末（只影响解析，不影响校验结果）；`attachment://` 引用的附件状态须为 `complete` 或 `ready`，否则 `400 ATTACHMENT_INVALID`（随附件模块，错误码表已写）；解析库版本以第 6.5 节为准。
13. **规则第 10、11 条补充**：支持 `includeDeleted=true` 的列表接口共 4 个——`GET /courses/:courseId/questions`、`GET /questions/:questionId/answers`、`GET /questions/:questionId/comments`、`GET /answers/:answerId/comments`；已软删的回答和追问**不另设详情接口**，老师通过这些列表查看并用 `restore` 恢复；公式内的 `attachment://` 图片与代码外同口径（协议合法就放行，归属与状态按规则第 5、12 条校验，随附件模块）；「公式解析失败不回退成 Markdown」只是前端渲染要求，没有错误码（第 6.1、6.5、7、8 节）。
14. **（对应规则第 14 条）把实现中更严的两条写进规则（规则第 14 条，按规则表原文）**：① **公式内宁严勿松，优先于代码豁免**——公式节点内，即使嵌有代码形式的内容，只要出现图片语法 `![…](…)`，除 `![…](attachment://…)` 之外一律拒绝 `400 EXTERNAL_IMAGE_NOT_ALLOWED`，被禁标签同样拒绝；规则第 1 条的代码豁免只适用于不在公式内的代码。② **引用式图片**（完整式 `![alt][ref]`、折叠式 `![ref][]`、快捷式 `![ref]`）**不论有无定义、不论定义指向外链还是 `attachment://`、不论在代码外还是公式内，一律拒绝** `400 EXTERNAL_IMAGE_NOT_ALLOWED`（只有不在公式内的代码豁免）；只允许行内写法 `![…](attachment://…)`，前端插图也只生成这种写法（第 6.5 节）。
15. **（本记录第 15 项，对应规则第 14 条）`EXTERNAL_IMAGE_NOT_ALLOWED` 响应加 `error.details[0].reason`（规则第 14 条，产品经理已批准）**：取值仅 `EXTERNAL_URL` / `DATA_URI` / `IMAGE_REFERENCE` / `HTML_TAG`，错误码不变；同时命中多种时返回文档顺序（正文位置）中第一个命中的；公式内保守正则命中的 `![…]` 按实际写法归类（带 `(url)` 的按 URL / DATA，引用式按 `IMAGE_REFERENCE`）；`message` 保留修改提示，引用式用与前端一致的专用文案。详见第 6.5 节与第 1.2 节错误码表。
16. **（本记录第 16 项，对应规则第 15 条）问答模块实现裁定（规则第 15 条，产品经理 2026-11-11）**：① 规则第 9 条第 3、5 款冲突时**问题**以第 5 款为准：已软删的问题做 `hide` / `unhide` 返回 `404`，回答和追问仍按规则第 9 条第 3 款幂等 `200`（第 6.4、7.2、8.1 节）；② 采纳自己写的回答返回 `409 CANNOT_ACCEPT_OWN_ANSWER`（**新增错误码**，第 1.2、10 节）；③ 草稿课程下提问、回答、追问返回 `409 INVALID_STATE`（第 1.2、6.2、7、8 节）；④ 回答已关闭的问题 `409 INVALID_STATE`，追问同理，含挂在回答下的追问（第 7、8 节）；⑤ 已关闭的问题仍可采纳 / 取消采纳，状态保持 `closed`，只更新 `acceptedAnswerId`（第 10 节）；⑥ 通知（P0 五类）与搜索是 MVP P0，随问答模块交付（第 12、14 节），附件归属校验随附件模块；⑦ 后端不渲染公式、不锁 KaTeX 版本，前端锁定 katex 0.19.1 且依赖树只保留一份（第 6.5 节）；⑧ 口径补充（规则第 15 条第 8 款）：**课程状态只允许 draft→active、active→archived、archived→active，改回 draft 返回 `409 INVALID_STATE`**（前台 `PATCH /courses/:id`、后台 `PATCH /admin/courses/:id` 都适用，第 5.2、16 节；**推翻**此前「归档后再改（含取消归档）一律 409」，现在归档后单独的 `status: active` 放行，其它修改仍 409）；关闭问题 `PATCH /questions/:id` `{ "status": "closed" }`（作者或本课老师），重新打开 `{ "status": "open" }`，有被采纳回答的落为 `answered`、没有的落为 `open`（第 6.3 节）；409 的 `message` 不做接口约定（第 1.1 节）；取消或更改采纳在产品上算 1 类通知，通知码按第 12 节拆成 `acceptance_changed` / `acceptance_revoked` 两个，原回答作者与新被采纳回答的作者都收到（第 10、12 节）。

17. **规则第 15 条第 9 款落地（2026-11-19）**：隐藏问题 PATCH `status`（关闭/重开）作者及本课老师 `409 INVALID_STATE`、其它已登录用户 `404`，须先unhide；不影响规则第9条第5款允许的其它操作（§6.3）。归档课程仅负责人/后台管理员可单独提交 `status: active` 恢复，混其它字段或改name/description/term仍409，先恢复再修改，其他既有归档例外不变（§5.2、§16），不再列为待确认。

18. **采纳与改采通知最终对齐（2026-11-19，PM确认）**：采纳隐藏/软删回答，具备采纳权限且目标可见时统一409 INVALID_STATE，不可见者优先404（软删沿用原可见性）；移除§1.2、§10的400残留。§12明确acceptance_changed.entityId为被换掉的原回答id，answer_accepted.entityId为新回答id。PRD规则第5、6节及15.8无冲突，未改源规则。

---

## PRD 规则 → 接口 / 实现对照表

| PRD | 要点 | 接口与实现落点 |
| --- | --- | --- |
| 规则 1 | 学生自助注册；老师/管理员由后台开通；邮箱小写唯一；昵称 2–20 | `POST /auth/register`（忽略客户端传入的 `role`）；`POST /admin/teachers`、`POST /admin/admins`；`users.email` 规范化；`mustChangePassword` |
| 规则 2 | 密码 8–64 字母+数字；会话 7 天；多端；登出当前端；改密作废其他会话；失败按账号、按 IP 分别计数，5 次 / 15 分钟 | 见「多客户端鉴权与 CSRF」、`POST /auth/login|refresh|logout`、`POST /auth/change-password`；限流键分 `email` 与 `ip` |
| 规则 3 | 班级可选且课内共享；负责人/共同授课；邀请码格式、有效期、重置、失败限流；被移除须老师恢复成员，不能凭邀请码自行加入；老师不能用邀请码以学生身份加入 | `/courses`、`/classes`、邀请码与成员接口；`POST /courses/:id/members/:userId/restore`；`course_members.removal_kind`；全局角色为 `teacher` 的账号走邀请码加入一律拒绝 |
| 规则 4 | 离开后本人前台不可见历史；成员仍见原昵称；不硬删；旧通知打码且不可点 | 列表/详情/搜索均过滤非成员；`GET /users/me/*` 不含已离开课程；通知在**读取时**按当前权限打码 |
| 规则 5 | 软删/隐藏/置顶（最多 3 条，第 4 条拒绝）及可见性；采纳后不可删问题与被采纳回答，但提问者仍可改题干并打 `editedAt`；MVP 不保留编辑历史 | `POST/DELETE .../pin|hide|restore`；置顶前对课程行加锁计数；`editedAt`；采纳锁定在删除问题/编辑删除被采纳回答时强制 |
| 规则 6 | 唯一采纳、后写覆盖、不能采纳自己的回答、老师可采提问者自答、隐藏/软删已采纳则自动取消 | `POST/DELETE /questions/:id/accepted-answer`；`SELECT … FOR UPDATE`；通知补发 |
| 规则 7 | 可多则官方回答，不等于采纳；仅本课程老师操作 | `PUT/DELETE /answers/:id/official` |
| 规则 8 | 必须登录；空关键词不搜；范围不越权；默认搜索的隐藏/软删可见性；MVP 以大小写不敏感子串匹配验收，不规定中文分词器 | `GET /search`（`q` 必填）；前台不返回未加入课程；软删不进默认搜索；老师可搜本课隐藏题 |
| 规则 9 | 通知类型、不聚合、打码、被移除/主动退出差异、追问接收人 | `/notifications*`；发送规则与读取打码见第 12 节 |
| 规则 10 | 匿名：仅学生可匿名提问；学生接口不返回作者 id/姓名；不可事后改匿名状态 | 序列化层（见 4.5）；老师提交匿名拒绝 `ANONYMOUS_NOT_ALLOWED`；`isAnonymous` 创建后只读 |
| 规则 11 | 长度与上传硬限制；图片白名单；附件须鉴权；正文不得外链图片 | 校验管道 + `/uploads/*`、`GET /attachments/:id/url`；保存 Markdown 时在代码之外（含公式内）拒绝外链/`data:`/`<img>`，`EXTERNAL_IMAGE_NOT_ALLOWED`；只有代码豁免（第 6.5 节） |
| 规则 12 | 点赞问题和回答；不可给自己点；不返回点赞用户列表；无点赞通知 | `PUT/DELETE /questions|answers/:id/vote` |
| 规则 13 | 管理能力只在后台；管理员前台隔离；全站汇总不含正文；老师无课程级统计；管理员不能任教 | `/admin/*`（含 `GET /admin/question-queue`、`GET /admin/stats`）；管理员调用前台 `/teacher/queue` 一律 `403 FORBIDDEN`；`GET /teacher/stats` 对老师不在 MVP 开放，见第 15 节 |
| 规则 14 | 老师不改写学生正文，用追问/回答/官方回答补充 | `PATCH` 问题/回答时非作者即使是老师也 `403` |
| 规则 15 | 分页默认 20；限流建议目标；高峰 300 人在线；5xx < 0.1% / 5 分钟 | 第 1.4 节；`tech-stack.md` |
| 多端 / 小程序 | 业务接口不绑 Cookie；Web CSRF 仍有效；预留微信登录 | 第 2 节；`refresh_tokens.client_type`；`POST /auth/wechat` 预留 |
| 接口路径与错误码（已确认） | 文末 11 条路径 / 错误码为测试判定依据 | 见第 3、5、6、15、16 节及 `docs/prd-rules-v1.0-alignment.md` |

---

## 1. 统一约定

### 1.1 响应格式

成功：

```json
{
  "success": true,
  "data": {},
  "meta": { "page": 1, "pageSize": 20, "total": 100 }
}
```

列表默认 `page=1`，`pageSize=20`，最大 `50`。无分页（如班级列表）可省略 `meta`。失败：

```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "无权访问该课程",
    "details": null
  }
}
```

校验错误时 `details` 为 `[{ "field": "title", "message": "标题长度须为 5–80 字" }]`。其它情况为 `null`。禁止把堆栈、SQL、是否存在某邮箱等探测信息返回给客户端（注册重复邮箱的 `409 EMAIL_TAKEN` 是 MVP 保留的例外，用失败注册限流缓解，邮件验证注册放入迭代 2，见变更记录 v1.0.4）。未登录访问需登录资源：`401`，前端跳转登录。已登录但无权限 / 不可见：统一 `404 NOT_FOUND`（避免探测课程或内容是否存在），**`error.message` 的文案不属于接口约定**（可能随时调整措辞）：前端按 `error.code`（及 `details[].reason`）选择提示文案，不得解析或比对 `message`；测试只断言 HTTP 状态码和错误码（规则第 15 条第 8 款）。明确的业务禁则都带稳定 `code`：给自己点赞 `403 CANNOT_VOTE_OWN`、采纳自己写的回答 `409 CANNOT_ACCEPT_OWN_ANSWER`（规则第 15 条第 2 款）、第 4 条置顶 `409 PIN_LIMIT_REACHED`。

### 1.2 错误码

| HTTP | `error.code` | 说明 |
| --- | --- | --- |
| 400 | `VALIDATION_ERROR` | 参数不合法或超过硬限制。 |
| 400 | `INVALID_STATE` | 空关键词搜索等输入状态错误；不用于采纳隐藏或软删回答（见409行及§10）。 |
| 400 | `INVITE_CODE_INVALID` | 邀请码加入失败：码不存在、已重置作废、已过期、课程为草稿 / 已归档 / 已删除、格式不对，一律此码，文案「邀请码无效或已过期」，不区分原因；计入加入失败限流（第 1.4 节，15 分钟内第 6 次失败起 `429 RATE_LIMITED`）。被移除学生仍为 `403 MEMBER_REMOVED`，已在籍仍为 `409 ALREADY_MEMBER`。（PRD v1.0.6） |
| 400 | `ATTACHMENT_INVALID` | `attachment://` 引用的归属校验失败（附件不存在、不是本人上传、属于其他课程、已删除，或**附件不是 `complete` / `ready` 状态**——即上传尚未完成；库内完成上传后为 `ready`，已挂到本条内容的 `attached` 亦可），一律此码、不区分原因（防探测），整单拒绝。见第 6.5 节。（规则第 5、12 条） |
| 401 | `UNAUTHORIZED` | 未登录，或 access token 无效、过期。 |
| 401 | `INVALID_CREDENTIALS` | 对外文案统一为「账号或密码错误」。 |
| 401 | `INVALID_REFRESH_TOKEN` | refresh 无效、过期、已吊销，或跨模式使用；也用于宽限（10 秒）外再次使用已旋转的 refresh（复用，同时吊销该用户全部会话，不单独暴露「检测到复用」）。 |
| 400 | `EXTERNAL_IMAGE_NOT_ALLOWED` | Markdown 中**代码之外**含外链图片、`data:` 图片、引用式图片或被禁的 HTML 标签（`<img>` / `<picture>` / `<source>` / `<svg>` / `<image>`）；**公式内同样校验**，只有代码豁免（第 6.5 节）。`error.details[0].reason` 取 `EXTERNAL_URL` / `DATA_URI` / `IMAGE_REFERENCE` / `HTML_TAG` 之一（多种同时命中取正文中最先出现者；引用式 message 用专用提示文案，见第 6.5 节）。 |
| 403 | `FORBIDDEN` | 已登录但操作被禁止。 |
| 403 | `PASSWORD_CHANGE_REQUIRED` | 必须先改密（老师首次登录或管理员重置后）。 |
| 403 | `CSRF_REJECTED` | Web 端 refresh/logout 缺少合法 Origin 或自定义头；Web 模式 login / register 带了不在白名单内的 `Origin`。 |
| 403 | `ANONYMOUS_NOT_ALLOWED` | 非学生（课内老师等）尝试匿名提问。 |
| 403 | `ADMIN_CANNOT_BE_COURSE_TEACHER` | 试图将管理员加为课程负责人或共同授课老师。 |
| 403 | `MEMBER_REMOVED` | 被老师移除的学生试图凭邀请码自行加入。 |
| 404 | `NOT_FOUND` | 不存在或对当前用户不可见。 |
| 409 | `CONFLICT` / `EMAIL_TAKEN` / `ALREADY_MEMBER` / `PIN_LIMIT_REACHED` 等 | 冲突。 |
| 409 | `CANNOT_ACCEPT_OWN_ANSWER` | 采纳自己写的回答（提问者不能采自答、老师不能采自己写的回答；老师可以采提问者的自答）。前端对自己写的回答不显示采纳按钮。（规则第 15 条第 2 款，新增） |
| 403 | `QUESTION_LOCKED` / `ANSWER_LOCKED` | 提问者删除已有被采纳回答的问题；作者修改 / 删除已被采纳的回答（须先取消采纳）。 |
| 403 | `CANNOT_VOTE_OWN` | 给自己的问题 / 回答点赞。 |
| 409 | `REFRESH_SUPERSEDED` | 已被旋转的 refresh 在旋转后 ≤ 10.000 秒内又被提交（并发刷新）。不吊销任何会话；前端稍等后用当前最新的 refresh 再刷新一次。 |
| 409 | `INVALID_STATE` | 当前状态不允许该操作：**采纳隐藏或软删回答（目标可见且有采纳权限时409，目标不可见优先404，软删按既有可见性规则）**；**隐藏问题的 PATCH status**（作者/本课老师409，其它已登录用户404，须先unhide，规则第15条第9款）；已归档课程上的写操作（清单见第 5.7 节；取消归档须单独提交 `status: active`）；**课程状态改成不允许的迁移**（只允许 draft→active、active→archived、archived→active，规则第 15 条第 8 款）；恢复成员时目标不是「被移除」状态；负责人被移除 / 退出 / 经 teachers 接口被移除（须先转让）；转让目标不是本课共同授课老师；调班目标是老师；后台移除共同授课老师时目标是负责人；**在草稿（`draft`）课程下提问、回答、追问**（MVP 不支持发布前预置内容）；**回答或追问已关闭（`closed`）的问题**（含挂在回答下的追问）（规则第 15 条第 3、4 款）。部分其它状态错误仍用本表中的 `400 INVALID_STATE`（如空关键词搜索）。 |
| 413 | `FILE_TOO_LARGE` | 单张超过 5 MB。 |
| 415 | `FILE_TYPE_NOT_ALLOWED` | 非白名单类型（含 SVG、PDF、伪装文件）。 |
| 429 | `RATE_LIMITED` | 对外登录冷却文案：「尝试次数过多，请稍后再试」。登录失败、失败注册、改密原密码失败、加入课程失败（含无效邀请码，15 分钟内第 6 次起）均用此码。 |
| 500 | `INTERNAL_ERROR` | 未预期错误。 |
| 501 | `NOT_IMPLEMENTED` | 预留接口（如微信登录）。 |

### 1.3 服务端硬限制（超出一律拒绝）

| 字段 | 限制 |
| --- | --- |
| 邮箱 | 合法邮箱，存储与比对前转小写；一邮箱一账号 |
| 昵称 `displayName` | 2–20 字（去首尾空白后） |
| 密码 | 8–64 位，须同时包含字母和数字 |
| 课程名称 | 2–60 字 |
| 班级名称 | 1–40 字 |
| 问题标题 | 必填，5–80 字 |
| 问题正文 / 回答正文 | 各最多 10,000 字，额度不共用 |
| 追问 / 评论 | 最多 2,000 字 |
| 空内容 | 标题合法但正文为空、且没有图片、代码块或公式时，提问和回答均拒绝（允许「标题 + 图片/代码/公式」且正文字数为 0） |
| 图片 | JPG / PNG / WebP / GIF（按 MIME **和** 文件头检测，不以扩展名为唯一依据）；禁止 SVG 及其它类型；单张 ≤ 5 MB（`5242880` 字节）；单篇（同一问题、回答或评论）最多 9 张 |
| 邀请码 | 系统生成，字符集 **`ABCDEFGHJKMNPQRSTUVWXYZ23456789`**（排除 `0`/`O`/`1`/`I`/`L`），至少 10 位；**存储统一大写**，比对不区分大小写 |
| 搜索 `q` | 去首尾空白后至少 1 个非空字符（建议最短按 1 字接受，最长 64 字，超长拒绝） |

「字」按 Unicode 码点计（JavaScript ` [...str].length` / 同类），不按 UTF-8 字节。

### 1.4 限流建议目标（规则 15，非实测）

| 类别 | 阈值 |
| --- | --- |
| 登录失败 | 同一规范化邮箱连续失败 5 次，**或**同一 IP 连续失败 5 次，**分别计数**，任一达到即对该维度冷却 15 分钟；换 IP 不清零账号计数。邮箱格式不合法同样按「账号或密码错误」处理并计数 |
| 改密原密码错误 | 同一用户 15 分钟内失败 5 次后 `429 RATE_LIMITED` |
| 注册 | 只计**失败**的注册（含 `EMAIL_TAKEN` 与校验失败），同一 IP 每小时 20 次，第 21 次起 `429 RATE_LIMITED`；成功注册不计数 |
| 搜索 | 同一用户每分钟最多 30 次 |
| 写操作（提问 / 回答 / 追问） | 同一用户每分钟最多 20 次 |
| 加入课程失败 | 同一账号或同一 IP，15 分钟内最多 5 次失败，**第 6 次起** `429 RATE_LIMITED`（即使码正确也拦）。「失败」指 `400 INVITE_CODE_INVALID`；`403 MEMBER_REMOVED`、`409 ALREADY_MEMBER` 等码有效的结果不计 |
| 申请上传 | 建议同一用户每分钟 10 次 |
| 其它已认证 API | 建议同一用户每分钟 120 次 |

登录与加入课程的失败，存在与不存在的账号/邀请码采用相同口径与时序，避免枚举。

**响应时间与并发（已确认的建议目标，非实测，与规则 15 / PRD v1.0 一致）：**

- 工作假设：单校、单课程问题量数千级。
- 问题列表、通知列表、问题详情：中位数 < 200 ms，P95 < 500 ms；搜索 P95 < 1 s。
- 高峰同时在线 **300 人**时，上述时延目标仍然适用。
- **5xx 错误率 < 0.1%**（5 分钟滑动窗口；不含 4xx 与计划内维护）。

### 1.5 公共对象

`UserSummary`（学生视角遇到匿名作者时：`id`、`displayName`、`avatarUrl` 均为 `null`，`isAnonymous` 为 `true`；不要用假 id）：

```json
{
  "id": "3fa85f64-5717-4562-b3fc-2c963f66afa6",
  "displayName": "王老师",
  "avatarUrl": null,
  "role": "teacher",
  "isAnonymous": false
}
```

`AttachmentView`：

```json
{
  "id": "…",
  "filename": "screenshot.png",
  "contentType": "image/png",
  "size": 245760,
  "url": "https://s3.example.com/…签名GET…",
  "urlExpiresAt": "2026-11-10T21:25:00.000Z"
}
```

问题 / 回答 / 评论的详情均带 `attachments` 数组。正文里只存 `attachment://<attachmentId>`，前端用该数组把引用替换为 `url`。只替换数组中出现的 id，禁止把任意 URL 当图片源。

`QuestionSummary` 列表项（跨课程时含 `courseId` / `courseName` / `classId` / `className`）不含 `body`。

---

## 2. 多客户端鉴权与 CSRF

网页版之后会做微信小程序，因此接口和鉴权**不能绑定某一种客户端**，也不能只依赖浏览器 Cookie；同时 **Web 端 CSRF 防护必须仍然有效**。

### 2.1 原则

1. **所有业务接口只认请求头 `Authorization: Bearer <access_token>`，不读 Cookie。** 即使浏览器自动带上 refresh Cookie，业务接口也忽略它。因此对业务写接口而言，跨站请求即使能「带 Cookie」也没有可用的 access token（access 只在内存里，不会随跨站请求自动附带），**业务接口天然不受经典 Cookie CSRF 影响**。
2. **只有** `POST /auth/refresh` 与 `POST /auth/logout` 按客户端类型接受 refresh 凭证，见下。
3. Access token：JWT，15 分钟，响应体返回，Web 前端**只存内存**，禁止 `localStorage` / `sessionStorage`。载荷含 `sub`、`role`（全局角色）、`typ=access`、`iat`、`exp`。**不要**把课内角色写入 JWT。
4. Refresh token：不透明随机串（≥ 32 字节），只存 SHA-256 到 `refresh_tokens`；有效期 **7 天**（规则 2 会话期）。旋转刷新 + 复用检测：已被旋转的 token 再次出现，旋转后 **≤ 10.000 秒**（含正好 10 秒）视为并发刷新，返回 `409 REFRESH_SUPERSEDED`、**不吊销**；**> 10 秒**按复用处理，本次返回 `401 INVALID_REFRESH_TOKEN` 并吊销该用户**全部**会话（各端 access 立即 `401`，Web 同时清 refresh Cookie）。宽限只对「因旋转而吊销」的 token 生效，登出 / 改密 / 重置 / 复用吊销的 token 不给宽限。宽限秒数为服务端配置（`REFRESH_GRACE_SECONDS`，默认 10）。
5. 会话记录必须带 `client_type`（`web` | `miniprogram` | 预留 `app`）。**禁止跨模式使用**：Cookie 绑定的 web 会话不接受请求体里的 refresh；请求体模式的会话不接受 Cookie refresh。模式不一致视为 `INVALID_REFRESH_TOKEN`。
6. 两种模式共用：旋转、10 秒宽限与复用检测、改密作废其他会话、登录限流、多端同时登录、登出只结束当前这一条 refresh。

### 2.2 Web（默认）

登录 / 注册成功：

- 响应体返回 `accessToken`、`expiresIn`（900）、`user`（与 `GET /users/me` 同结构），**不返回 `refreshToken`**。`POST /auth/refresh` 成功时同样返回这三项（含最新 `user`）。
- `Set-Cookie`：

```
Set-Cookie: refresh_token=<opaque>; HttpOnly; Secure; SameSite=Strict; Path=/api/v1/auth; Max-Age=604800
```

`Path=/api/v1/auth`，只随 `/api/v1/auth/*` 发送，业务接口带不上。生产由前端同域反代，Cookie 的 Domain 即站点本身，`SameSite=Strict` 可在同源请求中正常带上。生产必须 `Secure`。本地 `http://localhost` 可按浏览器例外处理，但不得在生产关闭。

`POST /auth/refresh`、`POST /auth/logout` 要求：

- `credentials: 'include'`（以便带上 Cookie）。
- 请求头 `X-Requested-With: fetch`（自定义头，触发预检，简单表单伪造带不上）。
- `Origin`（或 `Referer` 回退，以 Origin 为准）必须落在服务端 CORS / 认证白名单内，否则 `403 CSRF_REJECTED`。
- **不**在 JSON 里传 `refreshToken`；若 Web 请求多带了请求体 token，直接忽略或直接拒绝（推荐拒绝，防止被诱骗成跨模式）。

生产环境采用**前端同域反代**，页面与 `/api/v1` 同源，refresh Cookie 会随 `/api/v1/auth/*` 自动携带，不必为 Web 主路径依赖跨域 CORS。开发若前后端不同源（不同端口），再配 CORS：白名单 `Origin`，`Access-Control-Allow-Credentials: true`，允许头含 `Authorization`、`Content-Type`、`X-Requested-With`、`X-Client-Type`；禁止 `Access-Control-Allow-Origin: *` 再配 credentials。无论是否同源，`/auth/refresh` 与 `/auth/logout` 仍校验 Origin 白名单（含本站 Origin）+ `X-Requested-With`。

页面刷新：内存中没有 access，前端先调 `POST /auth/refresh`（credentials + 自定义头）恢复会话；失败则视为未登录。

### 2.3 非浏览器客户端（小程序 / 预留 App）

登录或注册时带请求头 **`X-Client-Type: miniprogram`**（App 使用 `app`，MVP 可不开放）。此时：

- **不**设置 refresh Cookie。
- 响应体同时返回 `accessToken`、`refreshToken`、`expiresIn`、`user`。
- 客户端把 refresh 放到平台提供的安全存储（微信小程序的加密存储 / 用户隔离存储，不得写入可被其它小程序或页面脚本随便读的位置）。

刷新：`POST /auth/refresh`，JSON `{ "refreshToken": "<opaque>" }`，并继续带 `X-Client-Type: miniprogram`。服务端只从请求体取值，不读 Cookie。不要求 `X-Requested-With`，但建议仍校验 `X-Client-Type` 与会话上的 `client_type` 一致。

登出：请求体带 `refreshToken`（或同样的头），吊销该条。

未带 `X-Client-Type` 或值为 `web` 时，一律走 Web 模式（只写 Cookie、响应体无 refresh）。

### 2.4 请求 / 响应示例

**Web 登录** `POST /api/v1/auth/login`

```http
POST /api/v1/auth/login HTTP/1.1
Content-Type: application/json
Origin: https://qa.example.com

{"email":"student@example.com","password":"Abcd1234"}
```

```http
HTTP/1.1 200 OK
Set-Cookie: refresh_token=s.9f3a…; HttpOnly; Secure; SameSite=Strict; Path=/api/v1/auth; Max-Age=604800
Content-Type: application/json

{
  "success": true,
  "data": {
    "user": { "id": "…", "email": "student@example.com", "displayName": "小李", "role": "student", "mustChangePassword": false },
    "accessToken": "<jwt>",
    "expiresIn": 900
  }
}
```

**Web 刷新**

```http
POST /api/v1/auth/refresh HTTP/1.1
Origin: https://qa.example.com
X-Requested-With: fetch
Cookie: refresh_token=s.9f3a…
```

前端须使用 `fetch('/api/v1/auth/refresh', { method: 'POST', credentials: 'include', headers: { 'X-Requested-With': 'fetch' } })`。成功响应体与登录相同形状，含 `user`（与 `GET /users/me` 一致）、`accessToken`、`expiresIn`，**不含** `refreshToken`；并 `Set-Cookie` 写入新的 refresh（旋转，旧 Cookie 作废）。小程序刷新成功时响应体同样带 `user`，并返回新的 `refreshToken`。

**小程序登录**（头必须有 `X-Client-Type: miniprogram`）响应体比 Web 多 `refreshToken`，无 `Set-Cookie`。

**小程序刷新**

```http
POST /api/v1/auth/refresh HTTP/1.1
Content-Type: application/json
X-Client-Type: miniprogram

{"refreshToken":"s.aa12…"}
```

### 2.5 Access 过期后的刷新重试（Web）

1. 业务请求带 `Authorization: Bearer <access>`。若返回 `401 UNAUTHORIZED`（access 过期或无效）：
2. 若尚未为这次失败启动过刷新：发起**唯一**的 `POST /auth/refresh`（Web：`credentials:'include'` + `X-Requested-With:fetch`；并发的多个 401 共用同一个 Promise，避免刷新风暴）。
3. 刷新成功：把新的 access 写入内存，**重试原请求一次**。
4. 刷新返回 `401 INVALID_REFRESH_TOKEN` 或 `403 CSRF_REJECTED`：清空内存中的用户态，跳转登录。不要用业务接口的 Cookie 去「补救」。刷新返回 `409 REFRESH_SUPERSEDED`：说明另一个标签页 / 请求刚刚旋转过 refresh（Web 的 Cookie 已是新 token），**稍等片刻后再刷新一次**即可，不要清登录态；仍须在同一标签内合并并发刷新，跨标签尽量用 Web Locks 或 BroadcastChannel 只发一次。小程序同样适用。
5. 首屏（整页刷新）：没有 access，先执行第 2 步；失败则停在登录页，不必先闪业务错误。

小程序同样按 401 → refresh（请求体）→ 重试一次，失败则清理安全存储并回到登录。

### 2.6 上传与附件（与客户端无关）

预签名 PUT、附件签名 GET 都不依赖 Cookie，小程序与 Web 使用同一套接口。签名 GET 有效期 1 小时，过期后调 `GET /attachments/:id/url`（仍带 Bearer）。**备注：** 微信小程序须把对象存储（或 CDN）域名加入「downloadFile / 合法域名」列表，否则图片无法展示；这是小程序侧配置，接口本身不变化。

### 2.7 预留微信登录（MVP 不实现）

- 表字段预留 `users.wechat_openid`、`users.wechat_unionid`（可空、部分唯一），MVP 不读写。
- `POST /auth/wechat` 预留，MVP 返回 `501 NOT_IMPLEMENTED`。日后用 code 换 openid，绑定或创建账号，再按 `X-Client-Type` 走与本章相同的会话签发。

---


### 2.8 `user` 对象（login / refresh / `GET /users/me` 共用）

```json
{
  "id": "…",
  "email": "student@example.com",
  "displayName": "小李",
  "avatarUrl": null,
  "role": "student",
  "bio": null,
  "mustChangePassword": false,
  "createdAt": "2026-11-10T19:51:00.000Z"
}
```

`role` 为全局角色：`student` | `teacher` | `admin`（一个账号只有一个全局角色）。老师首次登录或管理员重置密码后 `mustChangePassword` 为 `true`；此时**仅** `POST /auth/change-password`、`POST /auth/logout`、`GET /users/me` 可调用，其余接口（**含** `POST /auth/refresh` 与全部业务接口）一律 `403 PASSWORD_CHANGE_REQUIRED`。强制改密期间整页刷新不能靠 refresh 恢复会话，需用仍有效的临时密码重新登录，并在 access 有效期内完成改密。

### 2.9 比最初文档更严的实现（已认可）

1. **access 立即失效**：JWT 的 `sid` 必须对应一个仍未吊销、未过期的会话。因此登出、改密（其它会话）、管理员重置密码、复用检测之后，对应会话的 access 立刻 `401`，不必等 15 分钟自然过期。
2. **Web 模式 login / register 校验 Origin**：请求若带了不在白名单内的 `Origin`，返回 `403 CSRF_REJECTED`（防登录 CSRF）；没有 `Origin` 的非浏览器调用不受影响。文档最初只要求 refresh / logout 校验。
3. **`refresh_tokens` 新增 `family_id`、`revoked_reason`**：`family_id` 是会话标识（轮换前后不变，access 的 `sid` 即此值）；`revoked_reason` 取 `rotated / logout / password / admin / reuse`，宽限与复用检测只针对 `rotated`。字段说明见 `database.md` 3.2。

---

## 3. 认证

路径均位于 `/api/v1` 下。Web 默认；小程序登录/注册加 `X-Client-Type: miniprogram`，差异见第 2 节。

### 3.1 注册

`POST /auth/register`　权限：公开（按 IP 限流：只计失败注册，每 IP 每小时 20 次）

请求：`{ "email", "password", "displayName" }`。全局角色固定为 `student`，请求里的 `role` 一律忽略。响应 `201`：与登录相同，含 `user`、`accessToken`、`expiresIn`（Web 另 Set-Cookie；小程序另含 `refreshToken`）。邮箱已占用 `409 EMAIL_TAKEN`（MVP 保留，以限流缓解枚举；邮件验证注册放入迭代 2）。限流只计**失败**的注册请求（`EMAIL_TAKEN` 与参数校验失败），同一 IP 每小时 20 次，第 21 次起 `429 RATE_LIMITED`；成功注册不计数。Web 模式带了不在白名单内的 `Origin`：`403 CSRF_REJECTED`（不计入失败次数）。

### 3.2 登录

`POST /auth/login`　权限：公开（按账号、按 IP 分别计数限流）

请求：`{ "email", "password" }`。响应 `200`：`{ user, accessToken, expiresIn }`（小程序加 `refreshToken`）。失败一律 `401 INVALID_CREDENTIALS`，文案「账号或密码错误」；**邮箱格式不合法也不单独报格式错**，同样返回它并计入登录限流。Web 模式带了不在白名单内的 `Origin`：`403 CSRF_REJECTED`。冷却中 `429 RATE_LIMITED`，文案「尝试次数过多，请稍后再试」（与注册、改密、加入课程限流同一错误码），不区分账号是否存在。

### 3.3 刷新

`POST /auth/refresh`　Web：Cookie + `credentials:'include'` + `Origin` 白名单 + `X-Requested-With: fetch`。小程序：请求体 `{ "refreshToken" }` + `X-Client-Type: miniprogram`。

响应 `200`：`{ user, accessToken, expiresIn }`（小程序加新的 `refreshToken`）。`user` 与 `GET /users/me` 相同，便于页面刷新后恢复会话不必再打一次 me。

**已旋转 token 再次提交（两种模式相同）：**

- 自该 token 被旋转的服务端记录时间起，经过时间 **≤ 10.000 秒（含正好 10 秒）**：`409 REFRESH_SUPERSEDED`，不吊销任何会话，Web 不清 Cookie；前端稍等后用当前最新的 refresh 再刷新一次。
- **> 10 秒**：按复用处理，本次返回 `401 INVALID_REFRESH_TOKEN`（与无效 / 过期 / 已吊销同一错误码），同时吊销该用户**全部**会话，各端 access 立即 `401`；Web 响应同时 `Set-Cookie` 清空 refresh Cookie。
- 宽限只对 `revoked_reason = rotated` 的 token 生效；登出、改密、管理员重置吊销的 token 立即重提只是 `401 INVALID_REFRESH_TOKEN`，不给宽限，也不触发复用吊销。

### 3.4 登出

`POST /auth/logout`　权限：持有当前 refresh（Web 走 Cookie 与 CSRF 校验；小程序走请求体）。吊销当前这一条 refresh。Web 同时 `Set-Cookie` 清空该 Cookie（`Max-Age=0; Path=/api/v1/auth`）。**幂等**：refresh 无效、已吊销或缺失时仍返回 `204`，不泄露 token 是否有效。Web 端的 Origin 与 `X-Requested-With` 校验照常，失败仍为 `403 CSRF_REJECTED`。前端无论结果都清本地登录态与该用户本地草稿。

### 3.5 修改密码

`POST /auth/change-password`　权限：已登录（强制改密期间也可调用）

请求：`{ "oldPassword", "newPassword" }`（管理员刚签发的临时密码场景，`oldPassword` 为该临时密码）。失败：原密码错误 `400 VALIDATION_ERROR`，`details[0].field = "oldPassword"`（不用 401，避免前端误当作 access 过期去刷新）；同一用户 15 分钟内失败 5 次后 `429 RATE_LIMITED`；新密码与原密码相同 `400 VALIDATION_ERROR`（`field = "newPassword"`）。成功后：作废该账号**其它**全部 refresh，仅保留当前这次改密所在会话（旋转并重签当前这条）；`mustChangePassword` 置 `false`。响应 `200`：`{ user, accessToken, expiresIn }`（小程序含新 `refreshToken`；Web 更新 Cookie）。

**忘记密码：** MVP **不做**自助找回，也**没有**「忘记密码」提交接口；登录页展示文案「忘记密码请联系管理员重置」。由管理员调用 `POST /admin/users/:id/reset-password`（见第 16 节）。邮箱自助找回为迭代 2。强制改密期间 `POST /auth/refresh` 仍返回 `403 PASSWORD_CHANGE_REQUIRED`（与 v0.3.1 相同，本版不改）。

### 3.6 预留微信登录

`POST /auth/wechat`　MVP 返回 `501 NOT_IMPLEMENTED`。

---

## 4. 用户

### 4.1 当前用户

`GET /users/me`　权限：登录　响应 `200`：第 2.8 节的 `user` 对象（包在 `data` 里）。

### 4.2 更新资料

`PATCH /users/me`　权限：登录　请求（均可选）：`{ "displayName", "bio", "avatarAttachmentId" }`。昵称须 2–20 字。不能改 `role`、`email`。响应 `200`：更新后的 `user`。

### 4.3 我的提问 / 我的回答

`GET /users/me/questions`　权限：登录

`GET /users/me/answers`　权限：登录

跨课程、分页（`page`、`pageSize`）。**只包含我仍是成员或仍在任教的课程**中、未软删的内容。已退出或被移除的课程不返回。学生视角对他人的匿名提问仍打码（自己的匿名提问可见，并带 `isAnonymous: true`）。列表项为问题摘要 / 回答摘要（回答带所属问题 `id`、`title`、`courseId`、`courseName`），回答列表正文可用截断 `snippet`。

### 4.4 他人公开资料

`GET /users/:id`　权限：登录　仅 `id`、`displayName`、`avatarUrl`、`role`、`bio`，无邮箱。注销则 404。

### 4.5 匿名字段的序列化（学生接口不得泄露作者）

在**序列化层**根据「当前调用者 + 接口通道」决定是否输出作者，而不是指望前端藏字段，也禁止做「先查再按角色漏字段」的同一份完整 JSON。

建议实现：

1. 查询仍按 `author_id` 联表，供服务端鉴权与教师视图使用。
2. 定义 `ViewerContext`：`userId`、`globalRole`、`courseRole`（本课程的负责人/共同授课老师/学生/非成员）、`channel`（`frontend` | `admin`）。
3. 对 `isAnonymous = true` 的问题，仅当满足以下之一才输出真实 `author` / `authorId`：
   - 调用者是作者本人；
   - `channel=frontend` 且调用者是**本课程在任老师**（负责人或共同授课）；
   - `channel=admin` 的管理后台接口。
4. 其它所有**学生可达**的接口（列表、详情、搜索、通知、`/users/me/*` 中涉及他人匿名提问等）一律不输出 `authorId`、`author.id`、`author.displayName`、`author.avatarUrl`；`author` 固定为 `{ "id": null, "displayName": null, "avatarUrl": null, "role": "student", "isAnonymous": true }`，通知来源为「匿名同学」。
5. 用独立 DTO / interceptor（例如 `serializeQuestion(question, ctx)`），单测覆盖：学生改 URL 取详情、搜索、通知，响应 JSON 全文不得出现该作者的 uuid 或昵称。
6. 不允许事后取消匿名，也不允许把已实名提问改为匿名；`PATCH` 忽略或拒绝改 `isAnonymous`。

管理员走前台时按非成员处理（404），不能在前台通知里看到真名。管理员只能在管理后台查看匿名提问的真实作者。

---

## 5. 课程、班级、邀请码、成员

课内角色：`owner`（课程负责人）、`teacher`（共同授课老师）、`student`。创建课程的老师自动成为负责人，并写入成员表。共同授课老师日常教学权限与负责人相同（提问、回答、官方标识、代为采纳、置顶/隐藏/软删与恢复、管理学生与邀请码），但**不能**添加或移除共同授课老师、不能删除或归档课程、不能转让负责权。

### 5.1 我的课程

`GET /courses`　权限：登录　返回我加入或任教的课程。查询：`page`、`pageSize`、`status`、`term`、`q`。管理员在前台**不加** `scope=all`（全站列表只在 `GET /admin/courses`）。

### 5.2 创建 / 详情 / 更新 / 删除

`POST /courses`　权限：**仅**全局角色为 `teacher`。管理员、学生调用一律 `403 FORBIDDEN`，管理员**不会**因此成为课程负责人。管理员建课只能走 `POST /admin/courses`，且必须指定一位全局 `teacher` 作为 `ownerId`。请求：`{ "name", "description?", "term?" }`。名称 2–60 字；**描述上限 10000 字、学期上限 32 字**，超出 `400 VALIDATION_ERROR`（前台、后台创建与编辑同）；描述按 Markdown 校验图片（第 6.5 节）。创建为 `draft`，创建者成为负责人，生成邀请码（默认有效期 7 天）。响应 `201`：详情（任课老师含邀请码与过期时间）。

`GET /courses/:id`　权限：该课成员或任课老师（管理员前台 404，全站列表走后台）。学生响应不含邀请码。含 `myRole`（`owner` | `teacher` | `student`）、`owner`、`description`、`term`、`studentCount`（在籍学生数）、`memberCount`（**在籍学生数 + 老师数**，老师含负责人与共同授课老师；被移除、主动退出、被取消任教的人不计，管理员不是成员、不计）、`questionCount`（未软删问题数）。

`PATCH /courses/:id`　权限：仅负责人（管理员改课程走 `PATCH /admin/courses/:id`）。请求可含 `name`、`description`、`term`、`status`（`draft` / `active` / `archived`）。共同授课老师调用返回 `403`。失败分支：

- **课程状态迁移（规则第 15 条第 8 款）**：课程状态只允许三种迁移：`draft`→`active`、`active`→`archived`、`archived`→`active`；改回 `draft`（含 `active`→`draft`、`archived`→`draft`）以及 `draft`→`archived` 一律 `409 INVALID_STATE`（规则第 15 条第 8 款），前台与后台两个 PATCH 都适用；同状态（如 `active`→`active`）不算迁移，不报错。
- **课程已归档后**：只放行**单独**的 `{ "status": "active" }`（取消归档，`archived`→`active`）；请求里同时带了 `name` / `description` / `term`、或只是重复 `status: "archived"`，仍 `409 INVALID_STATE`，数据不变。（规则第 15 条第 9 款已裁定：前台仅负责人、后台仅管理员可单独恢复；其它字段须先恢复后修改，其余既有归档例外不变。）
- 名称不合法（不足 2 字、仅空格、超过 60 字）：`400 VALIDATION_ERROR`，数据不变。
- 课程描述在代码之外（公式内同样校验）含外链图片、`data:` 图片或裸 HTML `<img>`：整单拒绝，`400 EXTERNAL_IMAGE_NOT_ALLOWED`（第 6.5 节；只有代码豁免，公式内同样校验）。
- 描述超过 10000 字、学期超过 32 字：`400 VALIDATION_ERROR`。

`DELETE /courses/:id`　权限：仅负责人（软删）或管理后台。共同授课老师 `403`。响应 `204`。

### 5.3 邀请码

`GET /courses/:id/invite-code`　权限：负责人或共同授课老师　响应：`{ "code", "expiresAt" }`。

`POST /courses/:id/invite-code/reset`　权限：同上　请求：`{ "expiresInDays": 7 }`（默认 7，由老师设定，必须为正整数）。系统生成新码（字符集 `ABCDEFGHJKMNPQRSTUVWXYZ23456789`，≥10 位，存大写，比对不区分大小写），**旧码立即作废**。响应：`{ "code", "expiresAt" }`。

`POST /courses/join`　权限：登录，且全局角色为 `student`（老师不能以学生身份加入他人课程；管理员不能靠前台加入获得任教权限，亦不能成为课内老师）

请求：`{ "inviteCode": "AB12CD34EF" }`。**只有 `active` 课程、且码未过期**才可加入；新建课程默认 `draft`，老师须先发布（`PATCH status=active`）学生才能加入（前端在草稿课程的邀请码处提示「课程未发布，学生暂时无法加入」）。

- **无效码：`400 INVITE_CODE_INVALID`**，文案「邀请码无效或已过期」（PRD v1.0.6）。码不存在、已重置作废、已过期、课程为草稿 / 已归档 / 已删除、格式不对，**一律同一状态码与文案，不区分原因**，不泄露课程是否存在或标题。（不再用 `404`。）
- **失败限流**：账号、IP 分别计数，15 分钟内允许 5 次失败，**第 6 次起 `429 RATE_LIMITED`**（即使码正确也拦）。每次 `INVITE_CODE_INVALID` 计一次失败；`MEMBER_REMOVED`、`ALREADY_MEMBER` 与成功不计。

- 已是在籍成员：`409 ALREADY_MEMBER`。
- 曾被老师**移除**（`removal_kind = removed`）：即使码有效也拒绝，`403 MEMBER_REMOVED`。须由负责人或共同授课老师在成员管理中执行「恢复成员」，学生将直接回到课程，无需再填邀请码或等待邮件。
- 曾**主动退出**（`removal_kind = left`）：可用**当前有效**邀请码重新加入。
- 老师（任教或非任教）与管理员：`403 FORBIDDEN`，不成为成员。
- 成功：课内角色 `student`，`classId` 默认空。响应 `201`：课程详情（学生视角）。

### 5.4 班级

`GET /courses/:id/classes`　权限：课内成员或任课老师　响应：`[{ "id", "courseId", "name" }]`，无分页。班级只做筛选，课内内容默认共享。

`POST /courses/:id/classes`　权限：负责人或共同授课老师　请求：`{ "name" }`（1–40 字）。响应 `201`：`{ id, courseId, name }`。

`PATCH /classes/:id`　权限：同上　请求：`{ "name" }`。

`DELETE /classes/:id`　权限：同上　软删，并将该班成员与问题的 `classId` 置空。响应 `204`。

同课程下未软删的班级名部分唯一。

班级相关错误码（PRD v1.0.6 第 6 条）：同一课程班级重名（含改名撞名）`409 CONFLICT`；调班（`PATCH /courses/:id/members/:userId`）时 `classId` 对应班级**不存在、已删除或不属于本课** `400 VALIDATION_ERROR`（不是 404）；调班目标是老师 `409 INVALID_STATE`；目标不在籍 / 非成员 `404 NOT_FOUND`。归档课程上增删改班级与调班一律 `409 INVALID_STATE`（第 5.7 节）。

### 5.5 成员

`GET /courses/:id/members`　权限：课内成员或任课老师。查询：`page`、`pageSize`、`role`、`classId`、`q`、`includeRemoved`。

- 默认（不传或 `includeRemoved=false`）：只返回在籍成员（`deleted_at IS NULL`）。全体课内成员可调用。
- `includeRemoved=true`：在结果中额外包含被老师移除的学生（`removal_kind = removed`，已软删）。**不包含**主动退出（`removal_kind = left`）的学生；那些人应自行用当前有效邀请码再加入，不能走「恢复成员」。该参数仅本课负责人或共同授课老师可用：**非本课成员（含非本课老师、管理员走前台）`404 NOT_FOUND`**（防探测，与列表本身一致，带不带该参数都一样）；**本课学生传入 `403 FORBIDDEN`**；负责人与共同授课老师 `200`。（PRD v1.0.6 第 4 条，更正此前「一律 403」的写法。）管理员走后台，前台按课程隔离处理。加上该参数后，`q`、`role`、`classId` 与分页的筛选范围覆盖这批已移除学生。
- `role`、`classId`、`q`、分页在两种模式下都适用。`classId` 对已移除成员按其离开时所在班级过滤；若原班级已删除，视为未分班，可用 `classId=none`（或 `unassigned`）。

条目字段：`user`、`role`、`classId`、`joinedAt`、`status`（`active` | `removed`）、`removalKind`（被移除时为 `removed`，在籍为 `null`）、`deletedAt`（ISO 8601，在籍为 `null`，取 `deleted_at`）。不返回邮箱给学生；负责人与共同授课老师可见邮箱。

响应示例（`includeRemoved=true` 时可能同时出现在籍与已移除条目）：

```json
{
  "success": true,
  "data": [
    {
      "user": { "id": "u_1", "displayName": "小李", "email": "li@example.com", "role": "student" },
      "role": "student",
      "classId": "c_1",
      "joinedAt": "2026-09-01T08:00:00.000Z",
      "status": "active",
      "deletedAt": null,
      "removalKind": null
    },
    {
      "user": { "id": "u_2", "displayName": "小王", "email": "wang@example.com", "role": "student" },
      "role": "student",
      "classId": "c_1",
      "joinedAt": "2026-09-01T08:00:00.000Z",
      "status": "removed",
      "deletedAt": "2026-10-12T11:20:00.000Z",
      "removalKind": "removed"
    }
  ],
  "meta": { "page": 1, "pageSize": 20, "total": 2 }
}
```


`PATCH /courses/:id/members/:userId`　**调班**（一门课里同一学生同一时刻只属于一个班级）。权限：负责人或共同授课老师。请求：`{ "classId": "<班级 id>" | null }`。`classId` 为 UUID 时将该学生调入该班（必须属于本课且未软删）；为 `null` 表示改为未分班。因 `course_members` 只有一列 `class_id`，不存在同时属于两个班的可能，调班即覆盖。亦可用于给尚未分班的在籍学生分班。改课内角色（升为共同授课）不走此接口。响应 `200`：更新后的成员对象。

`POST /courses/:id/members/:userId/restore`　权限：仅本课负责人或共同授课老师。对已移除（`removal_kind = removed`，已软删）的学生执行「恢复成员」：恢复该成员行，清空 `removal_kind`，课内角色仍为 `student`；若原 `classId` 对应班级仍存在则保留，否则置空。学生**立即**回到课程，不需要邮件、邀请码或额外确认。不存在待审批或另行邀请流程。主动退出的学生应自行用当前有效邀请码加入，不走本接口。响应 `200`：成员对象。

越权与状态错误码（与规则表 v1.0.1 一致）：

- 未登录：`401 UNAUTHORIZED`。
- 已登录但不是本课负责人或共同授课老师（含本课学生、非本课老师、未任教管理员走前台）：`404 NOT_FOUND`，**成员关系不变**，避免探测课程或该成员是否存在。
- 调用者确为本课负责人或共同授课老师，但目标不是「被移除」状态（仍在籍，或主动退出）：`409 INVALID_STATE`。

`DELETE /courses/:id/members/:userId`　权限：负责人或共同授课老师移除学生；或学生自己退出。

- 老师移除：`removal_kind = removed`，发「你已被移出课程」通知（仅通用文案，不可点击）。该学生不能再凭邀请码自行加入。
- 学生主动退出：`removal_kind = left`，**不**发「被移出课程」通知；旧通知按规则打码。之后可用当前有效邀请码再加入。
- 不能移除或退出导致课程零老师；负责人被移除或退出：`409 INVALID_STATE`，须先转让。共同授课老师可主动退出任教；老师不能经本接口移除其它老师（`403 FORBIDDEN`，应走 `DELETE /courses/:id/teachers/:userId`）。
- 归档课程：学生退出、老师移除学生**仍放行**（第 5.7 节）。

响应 `204`。

### 5.6 共同授课老师与转让负责人

`POST /courses/:id/teachers`　权限：**仅负责人**（管理员走 `POST /admin/courses/:id/teachers`）。请求体二选一：`{ "userId" }` 或 `{ "email" }`（前台添加表单用邮箱）。同时传两项或两项都缺，返回 `400 VALIDATION_ERROR`。`email` 先规范为小写再精确匹配。

查找与错误码（后台同一套）：

- 找不到该用户，或目标不是已开通的全局 `teacher`（含学生、未开通账号）：一律 `404 USER_NOT_FOUND`，不区分「学生存在」与「不存在」，也不暗示邮箱是否已注册。
- 目标是管理员：`403 ADMIN_CANNOT_BE_COURSE_TEACHER`。
- 目标已是本课共同授课老师或负责人：`409 CONFLICT`。
- 禁止自助加入。

响应 `201`：新增的共同授课成员对象。

`DELETE /courses/:id/teachers/:userId`　权限：仅负责人或管理后台（后台路径 `DELETE /admin/courses/:id/teachers/:userId`，第 16 节）。**目标是负责人：`409 INVALID_STATE`**，须先转让；目标不是本课共同授课老师 `404 NOT_FOUND`；共同授课老师调用 `403 FORBIDDEN`。响应 `204`。被取消后前台权限立即失效，历史回答保留，已打的官方标识不自动取消。

`POST /courses/:id/owner/transfer`　权限：仅现任负责人（管理员走 `POST /admin/courses/:id/owner/transfer`）　请求：`{ "userId" }`。目标必须已是本课程共同授课老师（因此也已是全局 `teacher`）。若目标全局角色为 `admin`，返回 `403 ADMIN_CANNOT_BE_COURSE_TEACHER`（即使其不在共同授课名单，也不改用其它错误码）。响应 `200`：更新后的课程详情。

转让错误码（PRD v1.0.6 第 6 条，前台与后台同）：目标不存在或不是全局老师（含学生）`404 USER_NOT_FOUND`；目标是全局老师但**不是本课共同授课老师**（含已被取消任教、转给自己）`409 INVALID_STATE`；目标是管理员 `403 ADMIN_CANNOT_BE_COURSE_TEACHER`；共同授课老师调用 `403 FORBIDDEN`，学生 / 非成员 `404`。课程不会出现零老师或双负责人。

### 5.7 归档课程的只读边界（PRD v1.0.6 第 3 条、v1.0.7 第 4 条）

归档（`status = archived`）课程对所有人只读，**读取接口不受影响**。

**仍放行**（归档后可以做）：

| 操作 | 路径 |
| --- | --- |
| 学生主动退出、老师移除学生 | `DELETE /courses/:id/members/:userId` |
| 增删共同授课老师 | `POST /courses/:id/teachers`、`DELETE /courses/:id/teachers/:userId`，及后台 `POST /admin/courses/:id/teachers`、`DELETE /admin/courses/:id/teachers/:userId` |
| 转让负责人 | `POST /courses/:id/owner/transfer`、`POST /admin/courses/:id/owner/transfer` |
| 删除课程 | `DELETE /courses/:id`（仅负责人，共同授课老师 `403`）、`DELETE /admin/courses/:id`（仅管理员） |

**一律 `409 INVALID_STATE`**（归档时不可做，数据不变）：

| 类别 | 路径 | 实现状态 |
| --- | --- | --- |
| 改课程（归档后只放行单独的 `status: active`） | `PATCH /courses/:id`、`PATCH /admin/courses/:id` | 已实现 |
| 重置邀请码 | `POST /courses/:id/invite-code/reset` | 已实现 |
| 班级增删改 | `POST /courses/:id/classes`、`PATCH /classes/:id`、`DELETE /classes/:id` | 已实现 |
| 调班 | `PATCH /courses/:id/members/:userId` | 已实现 |
| 恢复成员 | `POST /courses/:id/members/:userId/restore` | 已实现 |
| 提问、回答、追问及对应 `PATCH` 编辑 | `POST /courses/:courseId/questions`、`POST /questions/:questionId/answers`、`POST /questions/:questionId/comments`、`POST /answers/:answerId/comments`，`PATCH /questions/:id`、`PATCH /answers/:id`、`PATCH /comments/:id` | 随问答模块实现 |
| 点赞 | `PUT/DELETE /questions/:id/vote`、`PUT/DELETE /answers/:id/vote` | 随问答模块实现 |
| 采纳 | `POST/DELETE /questions/:questionId/accepted-answer` | 随问答模块实现 |
| 置顶、隐藏、恢复内容（问题） | `POST/DELETE /questions/:id/pin`、`POST /questions/:id/hide`、`POST /questions/:id/unhide`、`POST /questions/:id/restore` | 随问答模块实现 |
| 置顶、隐藏、恢复内容（回答、追问） | `POST /answers/:id/hide\|unhide\|restore`、`POST /comments/:id/hide\|unhide\|restore`（第 7.2、8.1 节） | 随问答模块实现 |
| 凭码加入 | `POST /courses/join` | 已实现：归档课程的码按无效码处理，`400 INVITE_CODE_INVALID`（不是 409） |

问答类路径若与第 6–10 节现有命名不一致，以本文第 6–10 节为准，规则只约束「归档时返回 `409 INVALID_STATE`」。

---

## 6. 问题

未解决定义：`status = open` 且 `acceptedAnswerId` 为空且未软删。关闭、隐藏不进入教师待办。

`hot` 分数（`sort=hot` 降序，同分按 `createdAt desc`）：

```
age_hours = 从 createdAt 到查询时刻的小时数（可含小数）
hot_score = (voteCount * 3 + answerCount * 2 + commentCount + viewCount * 0.05)
          / (age_hours + 2) ^ 1.5
```

其中 `answerCount`、`commentCount` 只统计**未隐藏且未软删**的回答与追问（所有查看者相同，规则第 8 条，口径见第 7.2 节）。

课程内列表排序：先按置顶（`pinnedAt` 倒序，最多 3 条），再按最近活动时间 `lastActivityAt` 倒序。跨课程流 `GET /questions` **不**把置顶提到全站顶部（置顶仅课程内生效）。按 `classId` 筛选时置顶区与列表采用第 6.0 节同一口径（具体班不含未分班置顶）。第 4 条置顶返回 `409 PIN_LIMIT_REACHED`，原 3 条不变；对课程行加锁后计数，避免并发超过 3 条。

### 6.0 `classId` 筛选约定

适用于 `GET /questions`、`GET /courses/:courseId/questions`（含该列表顶部的置顶）、`GET /search`、`GET /teacher/queue`、`GET /admin/question-queue` 的 `classId` 查询参数。置顶与普通列表采用同一口径。

| `classId` | 返回范围 |
| --- | --- |
| **不传**，或字面量 `all`（大小写不敏感） | 该查询范围内的**全部**问题，含已分班与未分班。 |
| 具体班级 UUID | **仅**该班问题，**不含**未分班（`class_id IS NULL`）的问题。若该 id 不属于当前课程（或无权访问），按越权处理（`404`）。置顶区同样只出现该班的置顶，不含未分班置顶。 |
| `none` 或 `unassigned`（大小写不敏感，二者同义） | **仅**未分班问题（`class_id IS NULL`），含未分班的置顶（若有）。 |

`none` / `unassigned` / `all` 不是合法 UUID，服务端须先识别这些字面量，不要当成「班级不存在」。

### 6.1 跨课程问题流

`GET /questions`　权限：登录

默认返回我加入或任教的所有课程中的问题（学生不可见 `hidden`，除非自己是作者；软删一律不进此列表）。查询参数：

| 参数 | 说明 |
| --- | --- |
| `courseId` | 限定一门课；无权限则 404 或空，不得泄露 |
| `classId` | 班级筛选，约定见 6.0；若同时传了 `courseId`，具体班级 id 须属于该课程 |
| `tag` | **标签 id**（UUID），不是名称或 slug |
| `sort` | `latest`（默认，`createdAt desc`）\| `hot` \| `unsolved`（未解决，再按 `createdAt desc`） |
| `page`、`pageSize` | 沿用第 1 节页码分页 |

列表项含 `id`、`title`、`status`、`isAnonymous`、`author`（按 4.5 打码）、`tags`、`courseId`、`courseName`、`classId`、`className`、计数、`hasAcceptedAnswer`、`pinnedAt`、`editedAt`、`createdAt`。不含 `body`。课程内更丰富的过滤仍可用 `GET /courses/:courseId/questions`（`status`、`authorId`、`mine`、`classId`、`tag`）。

`GET /courses/:courseId/questions`　权限：本课成员或任课老师（非成员 / 未任教管理员 `404`）。查询：`status`（`open` / `answered` / `closed` / `hidden`）、`authorId`、`mine`、`classId`（6.0）、`tag`、`page`、`pageSize`、`includeDeleted`。排序：置顶（`pinnedAt` 倒序，最多 3 条）在前，再按 `lastActivityAt` 倒序。学生看不到别人的隐藏问题，软删项不出现；用 `authorId` 过滤时不会暴露他人匿名提问（匿名问题不在结果里，除非 `authorId` 是自己）。 `includeDeleted=true`（规则第 10 条）：本接口额外包含已软删的项，**仅本课负责人或共同授课老师可用**；未登录 `401`，非本课成员（含未任教的管理员）`404`，本课学生 `403 FORBIDDEN`（与 `includeRemoved` 一致）。软删项带 `deletedAt`，正文照常返回，供老师判断是否恢复；该参数**不影响计数**。不传或 `false` 时软删项不出现。

### 6.2 提问

`POST /courses/:courseId/questions`　权限：成员或任课老师，课程 `active`。课程为草稿（`draft`）时返回 `409 INVALID_STATE`（规则第 15 条第 3 款；DEF-005）。

请求：

```json
{
  "title": "红黑树插入后如何旋转？",
  "body": "插入 42 之后……见 ![图](attachment://<id>)",
  "isAnonymous": false,
  "classId": null,
  "tagIds": [],
  "attachmentIds": ["…"]
}
```

`classId` 不传则默认取作者在该课成员记录上的班级。`attachmentIds` 以及正文中的 `attachment://<id>` 必须是**当前用户**上传、属于**本课程**、状态为 `complete` 或 `ready`（已完成上传，库内为 `ready`）的附件，成功后改为 `attached`。正文图片规则见 6.5。响应 `201`：问题详情（含 `attachments`、`editedAt`，新建时 `editedAt` 为 `null`）。

`isAnonymous`（请求里若写 `anonymous` 视为同义）仅当作者以**学生**身份在本课提问时可为 `true`。课程负责人或共同授课老师提交 `true` 时，服务端拒绝，`403 ANONYMOUS_NOT_ALLOWED`。匿名为 P1 能力，但上述权限与字段按规则 10 先落地；可用配置开关整体关闭匿名，关闭时学生传 `true` 亦返回校验错误。

### 6.3 详情 / 编辑 / 删除

`GET /questions/:id`　权限：在籍成员或任课老师（可见性按软删/隐藏规则）。含 `body`、`author`（打码）、`tags`、`acceptedAnswerId`、`editedAt`、`voted`、`classId`、`attachments`（每项含短时 `url`、`urlExpiresAt`）。浏览次数短时去重递增。

可见性：

- 软删：普通成员（含作者）前台 `404`；**本课程老师可以用 `GET /questions/:id` 打开已软删的问题（响应带 `deletedAt`），其他人仍 `404`**（规则第 10 条）；管理员只在后台看。**问题被软删后，前台除本课老师恢复（`POST /questions/:id/restore`）外，任何写操作（回答、追问、点赞、采纳、置顶、隐藏、改题、删除、其下回答 / 追问的隐藏恢复等）一律返回 `404`**（规则第 9 条第 5 点）。
- 隐藏：其他学生 `404`；作者与本课程老师前台可见；管理员只在后台看。**问题被隐藏后，能看到它的人（作者本人、本课老师）仍可回答、追问、点赞、采纳，其他学生看不到、也无法操作（`404`）**（规则第 9 条第 5 点）。隐藏与软删是两个独立状态（`hidden_at`、`deleted_at`）；对外 `status` 在隐藏期间输出 `hidden`，取消隐藏后还原为 `open` / `answered` / `closed`。

`PATCH /questions/:id`　权限：仅作者本人可改标题/正文/标签/班级（老师**不能**改写学生正文）。`isAnonymous` 不可改。无论是否已有回答、是否已被采纳，提问者都可以修改标题与正文；服务端在每次实际改动正文或标题时写入 `editedAt`（ISO 8601），响应中返回该字段，前台据此显示「已编辑」。**MVP 不保留编辑历史**（无版本表、不提供历史对比）。已有回答尚未采纳时，前端可额外提示「已有回答，请谨慎修改」。已有被采纳答案时，提问者**不能删除**该问题，也**不能**编辑或删除被采纳的回答，但**可以**继续改正文。正文仍须满足 6.5 的图片规则。

**关闭 / 重新打开问题**（规则第 15 条第 8 款）：同一个 `PATCH /questions/:id`，请求 `{ "status": "closed" }` 关闭，`{ "status": "open" }` 重新打开，**作者或本课程老师**都可以操作（只改 `status` 时老师不受「老师不能改写学生正文」限制，也不写 `editedAt`）。重新打开时服务端按实际情况落状态：**有被采纳回答的落为 `answered`，没有的落为 `open`**，响应返回问题详情。已关闭的问题不能再回答、追问（`409 INVALID_STATE`，第 7、8 节），但仍可采纳 / 取消采纳（第 10 节）。**问题隐藏期间不允许 PATCH `status` 关闭或重开**（规则第 15 条第 9 款）：作者及本课老师返回 `409 INVALID_STATE`，其他已登录用户仍 `404`，未登录 `401`；须先 `unhide`，再按正常权限操作。该限制也适用于混入正文等字段的请求，整单不写入；只针对 `status`，不取消规则第 9 条第 5 款中明确允许的回答、追问、点赞、采纳，作者仅修改正文仍沿用原权限。**非隐藏问题**同一请求里既改正文又改 `status` 时，仍只有作者能提交（含正文即按作者专属处理，老师 `403`）。隐藏/软删/恢复见 6.4。

**规则第 15 条第 10 款（15.10）**：仅提交 `status` 不更新 `editedAt`，已有非空时间也保持原值；仅当标题或正文实际改变才更新（标题先去首尾空白再比较，正文按原字符串比较）。非隐藏问题的非作者本课老师混提交 `status` 与 `title` / `body` 返回 `403 FORBIDDEN`、整单拒绝且无业务写入副作用，**即使标题或正文与当前值相同也一样**；不扩展其他字段权限。合法请求的业务判定中，不可见/软删优先 `404`，可见且隐藏的含 `status` 请求先按规则第 15 条第 9 款返回 `409 INVALID_STATE`，再判断内容权限。该优先级不改变既有请求校验：非法 DTO 仍先 `400 VALIDATION_ERROR`，空修改请求也仍为 `400`。

`DELETE /questions/:id`　权限：作者（无已采纳答案时软删）或本课程老师软删。已采纳则提问者删除被拒绝（`403 QUESTION_LOCKED`）。响应 `204`。

### 6.4 置顶 / 隐藏 / 恢复

均限本课程负责人或共同授课老师。

- `POST /questions/:id/pin` / `DELETE /questions/:id/pin`
- `POST /questions/:id/hide` / `POST /questions/:id/unhide`
- `POST /questions/:id/restore`（从软删恢复，教师管理入口）。`unhide` **只**清隐藏，`restore` **只**清软删；`unhide` / `restore` 对不处于对应状态的问题幂等 `200`（未软删 `restore`、未隐藏 `unhide`）；**已软删的问题再 `hide` 或 `unhide` 一律 `404`**（规则第 9 条第 5 款：软删问题的前台写操作一律 404，仅老师恢复除外；与规则第 9 条第 3 款冲突时问题以第 5 款为准，规则第 15 条第 1 款），回答、追问仍按第 3 款幂等 `200`。后台 `POST /admin/questions/:id/restore` 一次清除两者。成功 `200`，返回问题详情。

隐藏或软删后，按当前权限在通知读取时打码（见第 12 节）。归档课程上以上接口一律 `409 INVALID_STATE`（第 5.7 节）。回答、追问的隐藏 / 取消隐藏 / 恢复见第 7.2、8.1 节。

---

### 6.5 Markdown 图片与链接（保存时服务端校验）

适用于提问、回答、追问/评论的创建与编辑，以及**课程描述**（前台 `POST /courses`、`PATCH /courses/:id`，后台 `POST /admin/courses`、`PATCH /admin/courses/:id`）。

- **图片只允许** `attachment://<attachmentId>`（协议小写）引用本站已上传的图片。在**代码之外**，禁止 Markdown 外链图片（如 `![](https://…)`、`![](http://…)`、协议相对、相对路径）、`data:` URI 图片、**引用式图片**（规则第 14 条：完整式 `![alt][ref]`、折叠式 `![ref][]`、快捷式 `![ref]` 三种写法，**不论有无定义、不论定义指向外链还是 `attachment://`，一律拒绝**；只允许行内写法 `![…](attachment://…)`，前端插图也只生成这种写法）以及被禁的 HTML 标签。
- **被禁的 HTML 标签**：`<img>`、`<picture>`、`<source>`、`<svg>`、`<image>`，**按标签名边界判定、不分大小写**（`<sourced>`、`<imagex>` 不算），代码之外的 html 节点与公式内都用同一条正则 `/<\s*(img|picture|source|svg|image)(?=[\s/>]|$)/i`。
- 服务端在**保存时**校验：一旦在代码之外发现上述内容，**整次请求拒绝**，不部分保存、不允许剥离后保存，错误码 `400 EXTERNAL_IMAGE_NOT_ALLOWED`（`error.message` 提示不可使用外链图片，请先上传后再用 `attachment://` 引用），便于前端展示。混合内容（代码里有、代码外也有）同样整单拒绝。
- **被拒原因 `details[0].reason`（规则第 14 条，产品经理已批准）**：`400 EXTERNAL_IMAGE_NOT_ALLOWED` 的 `error.details` 为 `[{ "field": "<出错字段>", "message": "<同 error.message>", "reason": "<原因>" }]`，错误码不变，`reason` 取值**仅**以下四种：
  | `reason` | 含义 |
  | --- | --- |
  | `EXTERNAL_URL` | 行内图片 `![…](url)` 的地址不是 `attachment://<id>`：`http(s)://`、协议相对 `//`、相对路径、`javascript:` 等（`data:` 除外） |
  | `DATA_URI` | 行内图片 `![…](data:…)`（`data:` 不分大小写） |
  | `IMAGE_REFERENCE` | 引用式图片的三种写法：完整式 `![alt][ref]`、折叠式 `![ref][]`、快捷式 `![ref]`（有无定义均同；也含 `![ref] (…)` 这类中间有空格的写法，它按快捷式处理） |
  | `HTML_TAG` | 被禁的 HTML 标签 `<img>` / `<picture>` / `<source>` / `<svg>` / `<image>`（含畸形写法） |
  - **同时命中多种时，只返回文档顺序里第一个命中的**：按该写法在正文中的位置（字符偏移）先后，位置最靠前者为准；位置相同时以图片节点的判定为准。公式内的命中以公式的起点加公式内偏移折算。引用式图片的定义（`[ref]: …`）写在文末不影响顺序，按 `![…]` 写法所在位置。
  - **公式内保守正则命中的 `![…]` 按实际写法归类**，不统一归一类：紧跟 `(` 的是行内写法（括号没闭合也算），看括号里的地址归 `DATA_URI`（`data:` 开头）或 `EXTERNAL_URL`（其余）；其余（`![x][ref]`、`![x]`、`![x] (…)`）归 `IMAGE_REFERENCE`；公式内的被禁标签归 `HTML_TAG`。源码扫描（未定义的引用式、`x![0]` 之类）同此规则。
  - `message` 保留修改提示，随**第一个**命中的 `reason` 走：`IMAGE_REFERENCE` 用「正文含有引用式图片写法（如 ![文字] 或 ![文字][ref]），不允许使用。如果这里的「!」不是要插图，请把 ! 换成全角「！」、在 ! 和 [ 之间加空格，或写成 \!；如需插图，请上传图片后插入。」（与前端文案一致）；其余三种仍是「不可使用外链图片，请先上传后再用 attachment:// 引用」。响应里不回显违规地址。
- **只豁免不在公式内的代码**（PRD v1.0.6 第 9 条、v1.0.7 第 1、14 条）：被解析为**代码**的内容——``` 围栏代码块、`~~~` 围栏代码块、缩进代码块（4 空格或 Tab）、行内代码（含多个反引号包裹的）——按纯文本显示、不会出图，不参与外链图片、`data:` 图片与裸 `<img>` 校验。**未闭合的围栏**按 CommonMark 延续到文末，整段都算代码，同样豁免。适用于所有 Markdown 字段（问题、回答、追问、课程描述）。前提：前端渲染须保证代码内的 HTML 不被执行或渲染。
- **公式不豁免**（规则第 11 条，撤销此前的公式豁免）：remark-math 会把成对 `$` 之间的整段当作行内公式（例如「花了 $5 买书 ![](http://evil/x.png) 又花了 $10」），公式没有放图片的正当需要，所以公式节点（`$…$`、`$$…$$`，含**未闭合的块级公式延续到文末**）内的文本**照常校验**。后端按下面三条处理公式节点：
  1. 把公式的 `value` 用**不含 remark-math** 的 unified + remark-parse + remark-gfm 再解析一遍，走与正文相同的检查（image / imageReference / 被禁标签一律拒；再解析出来的 code / inlineCode 不再被当作图片处理，但见下一条）；
  2. 对公式**原始 value** 再跑一条保守正则 `/!\[[^\]]*\](?!\(\s*attachment:\/\/)/`：出现 `![…]` 而后面不是 `(attachment://` 即拒（含 `![x]`、`![x][ref]`、`![x](https://…)` 与不完整的写法）；命中后**即使该图片语法写在公式内嵌的代码里也拒**（如 `$\texttt{![](http://x)}$`、`` $`![x](http://a)`$ ``）——**公式内宁严勿松，优先于代码豁免**（规则第 14 条），代码豁免只适用于不在公式内的代码；
  3. 被禁标签用上面同一条标签正则。
  正常公式（如 `$a<b$`、`$\frac{1}{2}$`、`$[a](b)$`）、货币写法（`$5`）不受影响；公式里的 `![ok](attachment://id)` 与正文一样允许（协议合法就放行，归属与状态按附件模块规则校验；规则第 13 条）。**前端 KaTeX 必须 `trust: false`**（禁用 `\includegraphics`、`\href`、`\url` 等命令）；公式解析失败时只能按纯文本显示公式源码，不得回退成 Markdown 渲染。
- **「代码」「公式」的判定口径**：以 CommonMark + GFM + remark-math 的解析结果为准，后端校验与前端渲染**必须使用同一套解析语义**，避免一边当代码、一边当正文。后端实现：`unified 11.0.5` + `remark-parse 11.0.0`（micromark 4.0.3）+ `remark-gfm 4.0.1`（micromark-extension-gfm 3.0.0）+ `remark-math 6.0.0`（micromark-extension-math 3.1.0，默认 `singleDollarTextMath = true`），均为精确版本、默认配置，与前端同版本。解析成 mdast 后遍历，跳过 `code`、`inlineCode`，`math`、`inlineMath` 按上面三条处理，其余节点里拒绝 `image`（地址不是 `attachment://<id>`）、`imageReference`、被禁标签的 `html`（及畸形的 `<img` 文本）。**未定义的引用式图片**（`![a][nope]`、`![ref][]`、`![ref]` 没有对应定义）CommonMark 会解析成普通文字，所以另对**源码**再扫一遍（与前端同口径，第 14 条）：先把解析出的 `code` / `inlineCode`（不在公式内的代码）所占的源码范围置空，再对剩下的源码跑 `/!\[[^\]]*\](?!\(\s*attachment:\/\/)/`，命中即拒；`!` 前连续反斜杠为**奇数**个时 `\![…]` 是转义的字面文字、不算图片，**偶数**个（如 `\\![a][nope]`）反斜杠自己被转义、`![…]` 仍是图片写法，拒。因此 `\![a][ref]` 且 `ref` 有定义时 `!` 是字面字符、`[a][ref]` 是链接引用，放行。取舍（宁严勿松）：文字里恰好出现的 `x![0]`、不完整的 `![x](https://…`（无右括号）也会被拒，需要字面写时请放进行内代码或围栏代码。升级这些库须与前端同步，并用前后端共用样例 `shared/markdown-image-cases.json` 对跑。
- **KaTeX 版本（公式渲染，仅前端；已解决，规则第 15 条第 7 款）**：后端不渲染公式，也不调用 KaTeX，**不锁定 KaTeX 版本**（`katex 0.16.47` 只是后端 `micromark-extension-math` 的传递依赖，仅为满足其依赖声明；产品经理已同意）。前端已把 `katex` 锁定为 `0.19.1`（`package.json` 加了 `overrides`，依赖树里只保留这一份，`rehype-katex` 不再嵌套第二份）。**实际渲染用的是 katex 0.19.1，由 `rehype-katex 7.0.1` 调用**，选项为 `trust: false`、`throwOnError: false`、`strict: 'ignore'`、`maxSize: 50`、`maxExpand: 1000`、`output: 'htmlAndMathml'`。`trust: false`（禁用 `\includegraphics` / `\href` / `\url` 等命令）的前提不变。
- **`attachment://` 引用的归属校验**：被引用的 `attachmentId` 必须存在、未删除、状态为 `ready`（已完成上传；已挂到本条内容的 `attached` 亦可）、属于**当前用户**（上传者）、且 `course_id` 与当前内容的课程相同。不满足任一条，一律 **`400 ATTACHMENT_INVALID`**，不区分原因（防探测），整单拒绝（规则第 5、12 条）。创建/编辑时一并提交的 `attachmentIds` 与正文引用取并集，同一规则。新建课程时还没有课程 id，描述里不能出现 `attachment://`，须先创建再 `PATCH`。上传流程见第 13 节。
- **普通文字链接保留**：`[文字](url)` 仅允许 `http:` / `https:` 协议；`javascript:`、`data:` 等危险协议拒绝或剥离（见权限文档 XSS 节）。前端渲染文字链接时加 `target="_blank"` 与 `rel="noopener nofollow"`。

---

## 7. 回答

`GET /questions/:questionId/answers`　权限：可见该问题的人　分页，默认 `createdAt:asc`。条目含 `body`、`author`（含课内角色 `courseRole`，便于高亮老师）、`isOfficial`、`isAccepted`、`voted`、`voteCount`、`commentCount`、`attachments`、`hiddenAt`、`deletedAt`、`createdAt`、`updatedAt`。被隐藏的回答：其他学生不可见；作者与本课程老师可见。软删回答不出现在默认列表，老师加 `includeDeleted=true`（规则第 10 条）：列表里额外包含已软删的项，**仅本课负责人或共同授课老师可用**；未登录 `401`，非本课成员（含未任教的管理员）`404`，本课学生 `403 FORBIDDEN`（与 `includeRemoved` 一致）。软删项带 `deletedAt`，正文照常返回，供老师判断是否恢复；该参数**不影响计数**。不传或 `false` 时软删项不出现。

`POST /questions/:questionId/answers`　权限：成员或任课老师；问题未关闭；课程 `active`。**问题已关闭（`closed`）：`409 INVALID_STATE`**；**课程为草稿（`draft`）：`409 INVALID_STATE`**；归档课程 `409 INVALID_STATE`（规则第 15 条第 3、4 款）。请求：`{ "body", "attachmentIds" }`。允许提问者自答。正文图片与链接规则见 6.5。响应 `201`：回答对象（含 `attachments`）。通知提问者 `new_answer`（自己答自己的不通知）。

`PATCH /answers/:id`　权限：仅作者；**已被采纳则 403 ANSWER_LOCKED**（须先取消采纳）。老师不能改写学生回答正文。

`DELETE /answers/:id`　权限：作者在未被采纳时可软删；**禁止删除已采纳回答**（作者亦然，`403 ANSWER_LOCKED`）。**本课程老师调用就是软删**（MVP 无前台硬删；隐藏用显式接口，第 7.2 节）；若对已采纳回答软删，系统先自动取消采纳再执行，并按取消采纳补发通知。老师不能通过「让作者自行删除」绕过锁定——接口直接拒绝作者的删除。响应 `204`。

### 7.1 官方标识

`PUT /answers/:id/official`　权限：本课程老师　将回答标为官方。一门问题允许多则。不等于采纳，不自动采纳，不发通知（MVP）。

`DELETE /answers/:id/official`　权限：同上。取消官方标识不自动取消采纳。老师被取消任教后，已打标识保留，直至在任老师取消。

### 7.2 隐藏 / 取消隐藏 / 恢复回答（规则第 6、8、9 条，**随问答模块实现**）

与问题的 `hide` / `unhide` / `restore`（第 6.4 节）保持对称：

- `POST /answers/:id/hide`：隐藏回答（写 `answers.hidden_at`）。
- `POST /answers/:id/unhide`：取消隐藏（**只**清 `hidden_at`）。
- `POST /answers/:id/restore`：从软删恢复（**只**清 `answers.deleted_at`，教师管理入口）。
- 后台 `POST /admin/answers/:id/restore`（第 16 节）：**一次清除隐藏和软删两个状态**，一步恢复到正常可见。

规则：

- **权限**：本课负责人或共同授课老师。**未登录 `401 UNAUTHORIZED`**；**非本课成员 `404 NOT_FOUND`，其中未任教的管理员按非成员处理，同样 `404`**（管理员走后台恢复）；**本课学生 `403 FORBIDDEN`**（学生看不到的内容仍是 `404`）。
- **成功 `200`**，响应：更新后的回答对象（含 `hiddenAt`、`deletedAt`，为空或时间）。
- **归档课程：`409 INVALID_STATE`**（第 5.7 节）。
- **所属问题被软删**：前台除本课老师恢复该问题外任何写操作一律 `404`（第 6.3 节），回答的 hide / unhide / restore 也不例外。
- **隐藏和软删是两个独立状态**（适用于回答、追问；**问题**已软删时 `hide` / `unhide` 返回 `404`，见第 6.4 节、规则第 15 条第 1 款）：对不处于对应状态的内容操作（已软删的再 `hide`、未软删的 `restore`、未隐藏的 `unhide`）一律幂等返回 `200`，**只设置或清除自己的那个状态**，另一个状态不变；不重复补发通知，**计数也不重复变动**。
- **隐藏已采纳的回答**（软删同理，含老师 `DELETE /answers/:id`）：系统先自动取消采纳（`questions.accepted_answer_id` 置空、问题状态由 `answered` 回到 `open`；若当前为 `closed` 则保持 `closed`，不得改回 `open`（规则第 15 条第 5 款；DEF-005）），并按取消采纳补发通知（第 10 节），再执行隐藏。**之后取消隐藏 / 恢复，保持未采纳**，需要的话由提问者或老师重新采纳（第 10 节）。
- **计数口径（规则第 8、9 条）**：问题的 `answerCount`、`commentCount`（含热度分 `hot_score`，第 6 节）只统计**有效**内容（未隐藏且未软删），**所有查看者看到的数字相同，不按查看者区分**（避免泄露隐藏内容的存在）。
  - 问题 `answerCount` = 其下有效回答数；回答被隐藏或软删减一，取消隐藏或恢复加一（**只有**「是否有效」真的变化时才增减，所以重复操作、已软删再隐藏等都不动计数）。
  - 问题 `commentCount` = 问题下直属追问 + 回答下追问，**只统计追问自身及所属回答都有效**的。回答被隐藏、软删或恢复时，同步按该回答下有效追问数增减问题的 `commentCount`。
  - 回答自身的 `commentCount` 只统计其下有效追问（不看回答本身是否有效）。
  - 一条内容既隐藏又软删时，只有两个状态都解除才重新计入。
  - 全部在事务内维护：先锁问题行，再在锁内读取目标当前状态并增减，并发安全；按定义从明细重算的结果必须等于增量维护的数字（e2e 用重算函数断言）。
- **已软删的回答不另设详情接口**，老师通过 `GET /questions/:questionId/answers?includeDeleted=true` 查看并 `restore`（第 13 条）。
- 软删仍为 `DELETE /answers/:id`（第 7 节）；**本课老师调用 `DELETE` 就是软删**（MVP 无前台硬删）。

---

## 8. 追问 / 评论

`GET /questions/:questionId/comments`、`GET /answers/:answerId/comments`　权限：可见所属问题（及回答）的人。分页，`createdAt:asc`，两级（`parentId`）。每条含 `attachments`、`hiddenAt`、`deletedAt`。被隐藏的追问：其他学生不可见；作者与本课程老师可见。`includeDeleted=true`（规则第 10 条）：列表里额外包含已软删的项，**仅本课负责人或共同授课老师可用**；未登录 `401`，非本课成员（含未任教的管理员）`404`，本课学生 `403 FORBIDDEN`（与 `includeRemoved` 一致）。软删项带 `deletedAt`，正文照常返回，供老师判断是否恢复；该参数**不影响计数**。不传或 `false` 时软删项不出现。

`POST /questions/:questionId/comments`、`POST /answers/:answerId/comments`　权限：成员或任课老师，课程 `active`。**问题已关闭（`closed`）时追问返回 `409 INVALID_STATE`，挂在回答下的追问同样**；课程为草稿（`draft`）`409 INVALID_STATE`（规则第 15 条第 3、4 款）。所属回答已软删时不能再追问（`404`）。请求：`{ "body", "parentId", "attachmentIds" }`。`parentId` 最多再一层。不支持匿名。正文图片与链接规则见 6.5。响应 `201`：评论对象（含 `attachments`）。通知接收人见第 12 节。

`PATCH /comments/:id`　权限：仅作者，无固定时限。老师不改写学生评论。

`DELETE /comments/:id`　权限：作者，或本课程老师。**一律是软删**（`deletedAt`，MVP 无前台硬删；本课老师调用也是软删）。隐藏用显式接口 `POST /comments/:id/hide`（第 8.1 节）。响应 `204`。作者只能删自己的追问；本课学生删别人的追问 `403`。

### 8.1 隐藏 / 取消隐藏 / 恢复追问（规则第 6、8、9 条，**随问答模块实现**）

- `POST /comments/:id/hide`：隐藏追问（写 `comments.hidden_at`）。
- `POST /comments/:id/unhide`：取消隐藏（**只**清 `hidden_at`）。
- `POST /comments/:id/restore`：从软删恢复（**只**清 `comments.deleted_at`，教师管理入口）。
- 后台 `POST /admin/comments/:id/restore`：**一次清除隐藏和软删**。

权限、状态码、归档、幂等规则与第 7.2 节完全相同：本课负责人或共同授课老师；未登录 `401`；非本课成员（含未任教的管理员）`404`、本课学生 `403`；成功 `200`（返回更新后的追问对象）；归档课程 `409 INVALID_STATE`；对不处于对应状态的内容操作一律幂等 `200`、只动自己的状态。追问没有「采纳」，无自动取消采纳。**已软删的追问不另设详情接口**，老师通过 `GET /questions/:questionId/comments?includeDeleted=true` 或 `GET /answers/:answerId/comments?includeDeleted=true` 查看并 `restore`（规则第 13 条）。

**计数**：追问「有效」= 自身未隐藏且未软删。追问变为无效 / 有效时，直属追问只增减所属问题的 `commentCount`；回答下的追问增减该回答的 `commentCount`，且**仅当该回答当前有效时**才增减所属问题的 `commentCount`（回答无效期间，其下追问不计入问题的 `commentCount`，回答恢复时按有效追问数补回，见第 7.2 节）。重复操作不重复计数，所有查看者数字相同。

---

## 9. 点赞

`PUT /questions/:id/vote`、`DELETE /questions/:id/vote`

`PUT /answers/:id/vote`、`DELETE /answers/:id/vote`

权限：本课程成员或任课老师。响应：`{ "voted": true, "voteCount": 4 }`。重复 PUT 幂等。不能给自己的内容点赞（`403 CANNOT_VOTE_OWN`）。不对评论点赞。不提供点赞用户列表接口。不发通知。

---

## 10. 采纳

`POST /questions/:questionId/accepted-answer`　权限：提问者，或本课程老师

请求：`{ "answerId" }`。回答必须属于该问题、未软删、未隐藏。**任何人不能采纳自己写的那一条**（提问者不能采自答；老师不能采自己写的回答），返回 **`409 CANNOT_ACCEPT_OWN_ANSWER`**（规则第 15 条第 2 款；前端对自己写的回答不显示采纳按钮）。**本课程老师可以把提问者的自答采为最佳答案**。**采纳已隐藏或已软删回答**：具备采纳权限且目标可见时，统一 `409 INVALID_STATE`；**不可见者优先 `404 NOT_FOUND`**（先判目标是否属于该问题及可见性，再判采纳权限和业务状态）。软删仍按既有规则：普通成员包括作者不可见、本课老师可见；隐藏回答作者及本课老师可见。可见但既不是提问者也不是本课老师的调用者仍按原权限规则 `403`。回答不属于该问题或不存在也为 `404`。

**并发与唯一性（必须落地）：**

在同一事务中：

1. `SELECT … FROM questions WHERE id = :id FOR UPDATE`（锁住问题行）。
2. 再次校验问题状态与目标回答。
3. 将 `accepted_answer_id` 更新为新回答（后写覆盖先前值），`status = answered`。**已关闭（`closed`）的问题仍可采纳或取消采纳，状态保持 `closed`，只更新 `acceptedAnswerId`**（规则第 15 条第 5 款）；取消采纳同理，`closed` 不会变回 `open`。
4. 提交后按**最终**结果补发通知：新被采纳者收到 `answer_accepted`；原被采纳者（若有且与新被采纳者不是同一作者）收到 `acceptance_changed`（被更改）；单纯取消 / 因隐藏或软删被动取消时原被采纳者收到 `acceptance_revoked`；不通知操作者自己（第 12 节）。不要按请求发出时的旧状态预先发一串错乱通知。

也可用等价的条件更新，但必须以问题行为互斥粒度，保证同一时刻只有一条已采纳。重复采纳同一回答须幂等。

响应 `200`：问题详情中的 `acceptedAnswerId`、`status`。被采纳回答正文锁定。

`DELETE /questions/:questionId/accepted-answer`　权限：同上。清除采纳，状态回到 `open`（已关闭的问题保持 `closed`，规则第 15 条第 5 款），原作者收到 `acceptance_revoked` 通知，锁定解除。响应 `200`；本来就没有采纳时幂等 `200`、不发通知。

管理员不能在前台代为采纳。

---

## 11. 标签（P1，预留筛选参数）

MVP 若尚未做标签管理，`tag` 过滤可先返回空或忽略并在文档中保持形状。参数名 `tag`，值为**标签 id**。

`GET /courses/:courseId/tags`　权限：成员或任课老师

`POST /courses/:courseId/tags`　权限：本课程老师　请求：`{ "name" }`

`DELETE /tags/:id`　权限：本课程老师　软删并去掉关联。

---

## 12. 通知

P0 类型：`new_answer`（被回答）、`new_comment`（被追问）、`answer_accepted`（被采纳）、`acceptance_changed`（更改采纳，可与取消合并为一次「取消/更改」或分两条，须让原作者和新作者都收到）、`acceptance_revoked`（取消采纳）、`member_removed`（被移出课程）。点赞、置顶、官方标识不发通知。不做聚合，每次事件一条。

**追问接收人：**

- 追问挂在某一则回答下：通知该回答的作者；
- 追问挂在整道问题上：通知该问题的全部回答者；
- 若追问人不是提问者，同时通知提问者；
- 不通知未参与该问题的其他成员；任课老师若不在上述集合中，MVP 不额外群发；
- 不通知自己。

`GET /notifications`　权限：登录，只返回自己的（已软删的不返回）。查询：`page`、`pageSize`、`unread=true`。按 `createdAt` 倒序。`meta` 在 `page` / `pageSize` / `total` 之外带 `unreadCount`（该用户全部未读数，不受 `unread` 过滤影响）。条目形状：

```json
{
  "id": "…", "type": "new_answer", "entityType": "answer", "entityId": "<回答 id>",
  "payload": { "questionId": "…", "questionTitle": "红黑树怎么旋转？", "excerpt": null, "message": "共同授课回答了你的提问" },
  "actor": { "id": "…", "displayName": "共同授课", "avatarUrl": null, "role": "teacher", "isAnonymous": false },
  "readAt": null, "createdAt": "…", "clickable": true
}
```

`entityType` / `entityId`：`new_answer` 指向新回答；**`answer_accepted.entityId` 是新被采纳回答的 id，`acceptance_changed.entityId` 是被换掉的原回答 id**（不是新回答id），两者 `entityType` 均为 `answer`；`acceptance_revoked` 指向被取消采纳的原回答；`new_comment` 指向追问；写入时只存 id（`questionId`、`answerId`、`commentId`），不存标题、摘录、作者名快照，读取时现算。`excerpt` 目前恒为 `null`（不附正文）。

**写入时机与接收人（规则第 15 条第 6 款，P0 五类 + `member_removed`）**：均在事务提交**之后**按最终结果写入，不通知操作者自己，每次事件一条、不聚合。`new_answer`：提问者。`new_comment`：按上面的追问接收人规则（回答下的追问通知该回答作者，问题上的追问通知该问题全部未软删回答的作者；追问人不是提问者时同时通知提问者；同一人只一条）。`answer_accepted`：新被采纳回答的作者。`acceptance_changed`：被更换掉的原被采纳回答的作者（与新被采纳回答不是同一作者时）。`acceptance_revoked`：取消采纳，或因回答被隐藏 / 软删而被动取消采纳时，原被采纳回答的作者。`member_removed`：学生被老师移出课程时（成员模块写入）。通知写入失败只记服务端日志，不使已成功的问答操作返回 5xx。

**读取时打码（不要只靠写入时快照）：** 按接收者**当前**权限决定摘要与是否可点击。

- 仍有权查看对应内容：摘要可用问题标题或短摘录，不附正文；`clickable: true`。
- 已离开课程、或对隐藏/软删后当前无权查看：`title`/`excerpt` 置空，`message` 为「该内容已不可访问」或「你已被移出课程」，`clickable: false`。不得继续下发原标题或摘录。
- `member_removed` 自始即为通用文案、不可点击，不含课程内问题标题。
- 学生侧匿名来源一律「匿名同学」，不出现真实姓名或作者 id；本课程老师前台通知可显示真名（序列化按 4.5，学生调用同一条通知不得带回该字段）。

跳转时仍须再校验成员资格与可见性。

`GET /notifications/unread-count`　`{ "unreadCount": 3 }`（不含已软删的）

`POST /notifications/:id/read`　仅本人（别人的、不存在的、已删的一律 `404`）。成功 `200`，返回该条通知（按当前权限打码）；重复调用幂等，保持第一次的 `readAt`。

`POST /notifications/read-all`　`{ "updated": n }`（本次新标记已读的条数；已读的不计）

`DELETE /notifications/:id`　仅本人，软删，`204`（别人的 / 不存在 / 已删 `404`）。

---

## 13. 文件上传与附件

对象存储不公共读。三步上传，与客户端无关（小程序须把存储/CDN 域名加入合法域名，见 2.6）。

### 13.1 申请预签名

`POST /uploads/presign`　权限：登录且为该课成员或任课老师

请求：`{ "filename": "screenshot.png", "contentType": "image/png", "size": 245760, "courseId": "…" }`

校验：`size <= 5242880`；`contentType` 仅 `image/jpeg`、`image/png`、`image/webp`、`image/gif`；扩展名与 MIME 一致。响应 `201`：

```json
{
  "success": true,
  "data": {
    "attachmentId": "…",
    "uploadUrl": "https://s3.example.com/…",
    "method": "PUT",
    "headers": { "Content-Type": "image/png" },
    "expiresAt": "2026-11-10T20:35:00.000Z"
  }
}
```

客户端对 `uploadUrl` 发 `PUT`，带返回的 `headers`。此时状态为 `pending`。

### 13.2 确认上传

`POST /uploads/:attachmentId/complete`　权限：上传者本人

请求体为 **`{}`**（不要在此传 `targetType` / `targetId`；挂载在创建或编辑问题/回答/评论时通过 `attachmentIds` 完成）。

服务端对对象存储做 **`HEAD`**（或等价元数据读取）：对象必须存在，大小与 MIME 须与申请时一致，否则拒绝并保持非 `ready`。通过后状态改为 `ready`。响应 `200`：附件对象（可含用于预览的短时 `url` 与 `expiresAt`；写入 Markdown 仍用 `attachment://<id>`）。

未 `complete` 的 `pending` 记录超过 24 小时后，在下一次 `presign` 时清理（状态改为 `aborted` 并删除对象）。

### 13.3 刷新签名 URL

`GET /attachments/:id/url`　权限：对该附件所属课程仍是成员或任课老师（并满足内容可见性；软删内容对无权者 404）

响应 `200`：

```json
{
  "success": true,
  "data": {
    "url": "https://s3.example.com/…签名GET…",
    "expiresAt": "2026-11-10T21:27:00.000Z"
  }
}
```

签名 GET 有效期 **1 小时**。前端在图片加载失败或临近过期时调用本接口替换。

### 13.4 在内容响应中的 `attachments`

问题、回答、评论的**详情与带正文的列表项**都带 `attachments: [{ id, filename, contentType, size, url, urlExpiresAt }]`。列表若不含正文，可以不下发 `url`，但详情必须带。`url` 为按权限签发的短时 GET。前端把正文中的 `attachment://<id>` 替换为对应 `url`。

`DELETE /uploads/:attachmentId`　权限：上传者或本课程老师　软删并计划删除对象。响应 `204`。

单篇最多 9 张：绑定到内容时，正文里的 `attachment://` 与 `attachmentIds` 取并集，超过 9 张 `400 VALIDATION_ERROR`。尚未绑定的 `ready` 图片不计入这一篇的张数。

---

## 14. 搜索

`GET /search`　权限：必须登录

| 参数 | 必填 | 说明 |
| --- | --- | --- |
| `q` | 是 | 去空白后非空，否则不执行搜索，返回 `400 INVALID_STATE` 并提示输入关键词（不得把全量问题倾倒出来） |
| `courseId` | 否 | 限定一门课（须已加入或任教，否则 404 / 空） |
| `classId` | 否 | 班级筛选，约定见 6.0（具体 id **不含**未分班；`none` 仅未分班；不传为全部）。若同时传 `courseId`，具体班级 id 必须属于该课 |
| `tag` | 否 | **标签 id** |
| `page`、`pageSize` | 否 | 默认 20 |

不传 `courseId` 时，在「我加入或任教的全部课程」中搜，结果不得越出该范围。管理员前台搜不到任何其未加入的课程（管理员不能任教，故前台全站搜不到课内内容）；全站搜索只在 `GET /admin/search`。

MVP 只搜**问题标题和正文**。验收以**大小写不敏感的子串匹配**为准，不规定特定中文分词器（实现可用 `pg_trgm` / `ILIKE`）。不搜回答、评论、作者名。默认搜索：学生看不到已隐藏（除非自己是作者）或已软删；本课程老师可搜到本课已隐藏，软删只进教师管理入口或后台，不进默认搜索。

响应条目含问题摘要（同 `GET /questions` 的列表项，不含 `body`）、`snippet`、`courseId`、`courseName`、`classId`。作者字段按 4.5 打码。`snippet` 是**纯文本**：把空白压成空格，取第一处命中前后各 40 个字（命中只在标题时取正文开头 80 个字），被截断处加 `…`；服务端不插入任何 HTML 高亮标记，前端须按文本渲染（不当 HTML）。`%`、`_`、`\` 按字面匹配。排序：标题命中的在前，再按 `createdAt` 倒序。限流：每用户每分钟 30 次，超出 `429 RATE_LIMITED`（配置 `SEARCH_MAX_PER_MINUTE`）；`q` 空白时先返回 `400 INVALID_STATE`，不消耗限流额度。`GET /admin/search`（第 16 节）规则相同，另可含隐藏项，软删需 `includeDeleted=true`，作者真名可见。

---

## 15. 教师待办与统计

### 15.1 `GET /teacher/queue`（MVP）

权限：至少在一门课担任负责人或共同授课老师。返回这些课程中的**未解决问题**，默认按 `createdAt` **升序**（先处理更早的）。查询：`courseId`、`classId`（约定见 6.0）、`page`、`pageSize`。指定 `courseId` 时必须是该课任课老师，否则 404。

条目同问题摘要，另含等待时长等可选字段。

**关于管理员：** 前端希望全局管理员调用本接口即返回全部课程（可用 `courseId` 缩小）。**按 PRD 规则 13，前台不这样做。** 管理员不能任教，调用前台 `GET /api/v1/teacher/queue` **一律返回 `403 FORBIDDEN`**，不返回空列表，也不得借此浏览课程标题与内容。管理员的全站未解决队列使用管理后台 `GET /admin/question-queue`（可 `courseId`、`classId` 过滤，`classId` 同样遵循 6.0），不走前台教师入口。

### 15.2 `GET /teacher/stats`（非 MVP）

**与 PRD 规则 13 冲突，以 PRD 为准：**「学生和老师在 MVP 没有课程级统计（可放迭代 3）」；「查看全站数据仅后台提供」。

- MVP：**不向任课老师开放**此前台接口（返回 `501` 或文档约定暂不实现）。
- 管理员全站汇总（用户数、课程数、提问/回答数等，**不含个人敏感正文**）使用 `GET /admin/stats`，不是前台 `/teacher/stats`。
- 迭代 3 若开放老师课程统计，再启用本路径：查询 `courseId?`、`from`、`to`（默认近 90 天至现在，按问题 `createdAt`）；`solvedRate` 为 **0–1 的小数**（无问题为 `0`）；可按课程分组。

预留响应形状（迭代 3 / 对照口径，便于前后端先约定字段）：

```json
{
  "success": true,
  "data": {
    "overall": {
      "questionCount": 40,
      "solvedCount": 30,
      "solvedRate": 0.75,
      "avgFirstResponseMinutes": 42.5,
      "unansweredCount": 6
    },
    "byCourse": [
      {
        "courseId": "…",
        "courseName": "数据结构 2026 秋",
        "questionCount": 40,
        "solvedCount": 30,
        "solvedRate": 0.75,
        "avgFirstResponseMinutes": 42.5,
        "unansweredCount": 6
      }
    ]
  }
}
```

**首次响应：** 该问题下，由所属课程**当时或现在**课内角色为负责人或共同授课老师的用户，所发表的未软删「回答」或「评论」（含挂在该问题之回答下的评论）中，最早一条的 `createdAt`。耗时 = 该时刻 − 问题 `createdAt`，分钟向下取整，最小 0。`avgFirstResponseMinutes` 只对窗口内已产生首次响应的问题求平均，保留 1 位小数；若没有已响应问题则为 `null`（不要写成 0）。`solvedCount` 以已采纳为准；`unansweredCount` 为 `answerCount = 0` 的问题数。

---

## 16. 管理后台

前缀 `/api/v1/admin`。权限：全局 `admin`。未登录 `401 UNAUTHORIZED`；已登录的老师或学生（即使是某课负责人）访问任意 `/admin/*` 一律 `404 NOT_FOUND`（不用 403，不暴露入口）。这些能力不出现在前台课程页。

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `POST` | `/admin/teachers` | 开通老师：请求 `{ "email", "displayName" }`。服务端生成临时密码，`mustChangePassword=true`。响应 `{ "user", "temporaryPassword" }`，临时密码**只在该响应中出现一次**，禁止写入日志或审计原文。不发邮件。 |
| `POST` | `/admin/admins` | 添加后续管理员（不能自助注册）。不能去掉最后一位管理员。不能把已有老师/学生「兼」成管理员而不改其唯一全局角色——若要提升角色须先明确产品流程；MVP 仅新建管理员账号。 |
| `GET` | `/admin/users` | 用户列表：`q`、`role`、分页。含邮箱、`lastLoginAt`。 |
| `POST` | `/admin/users/:id/reset-password` | MVP 找回密码的唯一途径（不做自助/邮件找回，邮件找回为迭代 2）。请求体 `{}`。服务端生成新的临时密码，将 `must_change_password` 置为 `true`，**作废该账号全部会话**（含所有端、所有 `client_type`）。响应 `{ "temporaryPassword", "user" }`，临时密码只在该响应中返回一次，禁止写入应用日志、访问日志或审计字段。随后该用户须用临时密码登录，并仅能访问改密 / 登出 / `GET /users/me`。 |
| `GET` | `/admin/courses` | 全站课程，含已归档/软删筛选。 |
| `POST` | `/admin/courses` | 后台开课：`{ "name", "description?", "term?", "ownerId" }`。**必须**指定 `ownerId`（缺省返回 `400 VALIDATION_ERROR`），且必须是已开通的全局角色 `teacher`，不能是管理员或学生，否则 `403 ADMIN_CANNOT_BE_COURSE_TEACHER`。管理员本人不能成为负责人。 |
| `PATCH` | `/admin/courses/:id` | 后台编辑课程。权限仅管理员。请求字段与前台 `PATCH /courses/:id` 相同：可含 `name`、`description`、`term`、`status`（`draft` / `active` / `archived`）。未登录：`401 UNAUTHORIZED`。已登录但不是管理员（老师或学生，即使是该课负责人）：`404 NOT_FOUND`，课程数据不变；老师改课程走前台 `PATCH /courses/:id`。课程状态迁移与归档后只放行单独的 `status: active`（取消归档）同第 5.2 节（规则第 15 条第 8 款），其余 `409 INVALID_STATE`，数据不变。名称不合法（不足 2 字、仅空格、超过 60 字）：`400 VALIDATION_ERROR`，数据不变。课程描述在代码之外（公式内同样校验）含外链图片、`data:` 图片或裸 HTML `<img>`：整单拒绝，`400 EXTERNAL_IMAGE_NOT_ALLOWED`（第 6.5 节）。描述超过 10000 字、学期超过 32 字：`400 VALIDATION_ERROR`。归档与名称校验错误码同样适用于前台 `PATCH /courses/:id`。 |
| `DELETE` | `/admin/courses/:id` | 后台删除课程（软删）。**仅管理员**。成功 `204`；课程不存在或已删 `404 NOT_FOUND`。归档课程也可删（第 5.7 节）。非管理员：未登录 `401`，已登录 `404`（按本节 `/admin/*` 约定），课程不变。前台删除课程走 `DELETE /courses/:id`（仅负责人）。 |
| `DELETE` | `/admin/courses/:id/teachers/:userId` | 后台移除共同授课老师。**仅管理员**。成功 `204`，被移除者前台权限立即失效，历史回答保留。**目标是负责人：`409 INVALID_STATE`**（须先用 `POST /admin/courses/:id/owner/transfer` 转让）；目标不是本课老师 `404 NOT_FOUND`。归档课程也可操作。非管理员：未登录 `401`，已登录 `404`。 |
| `POST` | `/admin/courses/:id/owner/transfer` | 后台转让负责人。目标必须是本课共同授课老师（全局 `teacher`）；管理员不能成为负责人，否则 `403 ADMIN_CANNOT_BE_COURSE_TEACHER`；目标不存在或不是全局老师 `404 USER_NOT_FOUND`；目标不是本课共同授课老师 `409 INVALID_STATE`（同第 5.6 节）。归档课程也可转让（第 5.7 节）。 |
| `POST` | `/admin/courses/:id/teachers` | 后台添加共同授课老师。请求体与前台相同：`{ "userId" }` 或 `{ "email" }` 二选一，邮箱小写精确匹配。找不到或目标不是已开通的全局老师：`404 USER_NOT_FOUND`（不区分学生存在与否）；目标是管理员：`403 ADMIN_CANNOT_BE_COURSE_TEACHER`；已是本课共同授课或负责人：`409 CONFLICT`。归档课程也可添加（第 5.7 节）。 |
| `GET` | `/admin/questions` | 可按 `status=hidden\|deleted`、`courseId` 查看隐藏或软删内容（含正文，供处置）。 |
| `POST` | `/admin/questions/:id/restore` | 后台恢复：**一次清除隐藏和软删两个状态**，一步恢复到正常可见（管理员在前台没有入口）。回答、评论同理：`/admin/answers/:id/restore`、`/admin/comments/:id/restore`。成功 `200`；归档课程 `409 INVALID_STATE`；非管理员 `404`，未登录 `401`。 |
| `GET` | `/admin/question-queue` | 全站或按 `courseId` / `classId` 的未解决队列（管理员前台替代诉求）。`classId` 遵循 6.0 约定。 |
| `GET` | `/admin/stats` | 汇总：`userCount`、`courseCount`、`questionCount`、`answerCount` 等，**不含个人正文**。可选 `from`/`to`。 |
| `GET` | `/admin/search` | 全站搜问题标题和正文，`q` 必填，可 `courseId`、`classId`、`tag`（标签 id）。可含隐藏，软删需显式 `includeDeleted=true`。 |

内容审核队列、封禁账号属 P1（迭代 2），本版只预留，不作为 MVP 接口承诺。管理员恢复隐藏/软删属于 P0「全站课程管理」，不等于 P1 审核。

---

## 17. 客户端实现注意

1. 所有路径带 `/api/v1`。Web 用同域反代；业务请求只带 `Authorization: Bearer`，`credentials` 不必全局打开（仅 refresh / logout 需要 `credentials: 'include'`）。
2. `login` 与 `refresh` 都读取 `data.user`，结构同 `GET /users/me`。页面刷新先 `POST /api/v1/auth/refresh` 再进业务。
3. 时间字段统一输出 UTC 的 ISO 8601（`...Z`），前端按浏览器本地时区显示。软删或不可见资源对外 404。
4. Markdown 存原文；渲染前净化。图片只把 `attachments` 里出现的 `attachment://id` 换成 `url`。`url` 过期调用 `GET /attachments/:id/url`。
5. 超长与上传限制以服务端拒绝为准，前端提示只是辅助。
6. 收到 `PASSWORD_CHANGE_REQUIRED` 进入改密页（此状态下 `/auth/refresh` 也会 403，整页刷新需用临时密码重新登录）。收到 `INVALID_REFRESH_TOKEN` 回登录页。Markdown 图片只能用 `attachment://`，保存时若有外链图片会收到 `EXTERNAL_IMAGE_NOT_ALLOWED`。

7. **无服务端草稿接口（MVP）。** 提问与回答的草稿仅在浏览器本地自动保存（隔数秒以及页面切到后台/可见性变化时），并按**当前登录用户 ID** 隔离（同一浏览器、不同账号不得读到彼此草稿）。登出时清除本机上该用户的草稿，避免共享设备泄露。关闭标签或刷新但**不登出**时仍可恢复。提交成功后前端仍须清除本地草稿。追问不做本地草稿。后端不要实现 `POST /drafts` 一类接口。
8. 登录页展示「忘记密码请联系管理员重置」，不要做自助重置入口。
9. MVP 须在常见手机宽度下可用（响应式 Web 为 P0）。接口与鉴权不绑定浏览器 Cookie 以外的 Web 专用形态，以便网页版完成后再做微信小程序时复用（见第 2 节）。
