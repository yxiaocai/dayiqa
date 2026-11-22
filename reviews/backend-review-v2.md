# 后端文档复验（v2，对照 PRD v0.3.2）

- 日期：2026-11-11
- 结论：**通过**（原 1 条阻塞与 9 条建议均已在现行接口 / 库表约定中关闭；新增 1 条建议，无阻塞项）
- 评审对象（只读，未改后端文件）：`/workspace/dayi-qa/backend/docs/api.md`、`database.md`、`tech-stack.md`、`auth-and-permissions.md`、`review-response-v1.md`，以及 `prisma/schema.prisma`
- 对照：`/workspace/dayi-qa/reviews/backend-review-v1.md`、`/workspace/dayi-qa/prd-rules-v0.3.md`（v0.3.2）
- 方法：不采信回复中的「已解决」表述，逐条在文档与 schema 中核对现行约定；并抽查已确认规则是否回退。

## 总体结论

回复声称的 10 项修复，在 `api.md`、`auth-and-permissions.md`、`database.md`、`tech-stack.md` 与 `schema.prisma` 中均能找到对应、一致的现行口径：

- 前台 `POST /courses` 仅全局 `teacher`；管理员只能 `POST /admin/courses`，且必须指定老师 `ownerId`。
- 添加共同授课与转让负责权（前台与后台）均拒绝管理员，错误码 `403 ADMIN_CANNOT_BE_COURSE_TEACHER`。
- 非学生匿名提问 `403 ANONYMOUS_NOT_ALLOWED`。
- 「恢复成员」为 `POST /courses/:id/members/:userId/restore`，不发邮件、不用邀请码；主动退出仍走当前有效邀请码。
- 并发 300 与 5xx &lt; 0.1% 已写入建议目标。
- 保存时拒绝外部 / `data:` / 裸 `<img>` 图片，只允许 `attachment://`。
- 班级筛选：`all` / 不传为全部，具体班级 ID 不含未分班，`none` 与 `unassigned` 同义；置顶同一口径。
- 部分唯一索引与验收说明已写出完整 SQL（实现迁移时必须写入，不能只靠 Prisma 全列唯一）。
- 临时密码 / 首次登录 `mustChangePassword`、管理员重置作废全部会话、改密作废其它会话并重签当前会话；无自助找回接口。
- 邀请码字符集 `ABCDEFGHJKMNPQRSTUVWXYZ23456789`，至少 10 位，存储大写，比对不敏感。

抽查未发现已确认规则回退：课程隔离（非成员 / 管理员前台 404）、管理员不能任教、一门课同一时刻一个班级、教师队列对管理员 403、学生接口隐藏匿名作者、搜索子串匹配、采纳行锁与后写覆盖、已采纳回答锁定、登录按账号与按 IP 限流、无服务端草稿。

唯一未收口点：`api.md` 文首 v0.3 变更对照表仍写「须老师再次批准」，与现行 5.5 节「恢复成员」不一致，见下表末行。不构成阻塞。

## 问题清单

| 问题 | 严重程度 | 对应规则 | 结论 |
| --- | --- | --- | --- |
| 前台 `POST /courses` 允许管理员开课并成为负责人 | 已关闭 | 已确认规则 13；v0.3.2 第 4、5 条 | 已关闭。`api.md` 第 5.2 节写死仅全局 `teacher`，管理员或学生一律 `403 FORBIDDEN`，不会成为负责人。第 16 节 `POST /admin/courses` 必须带 `ownerId`，缺省 `400 VALIDATION_ERROR`，且必须是已开通的全局 `teacher`，否则 `403 ADMIN_CANNOT_BE_COURSE_TEACHER`。`auth-and-permissions.md` 权限矩阵「创建课程」行及段落后「创建课程口径」与此一致。全文未再出现「管理员若在前台开课，同时成为负责人」。 |
| `POST /courses/:id/teachers` 允许把管理员加为课内老师（旧文「或管理员，不推荐」） | 已关闭 | v0.3.2 第 5 条 | 已关闭。第 5.6 节与第 16 节后台 `POST /admin/courses/:id/teachers`、`…/owner/transfer` 均要求目标为全局 `teacher`，管理员返回 `403 ADMIN_CANNOT_BE_COURSE_TEACHER`。前台转让还要求目标已是本课共同授课老师。现行文档无「或管理员，不推荐」残留。 |
| 老师 / 管理员提交 `isAnonymous: true` 未在服务端拒绝 | 已关闭 | v0.3.2 第 3 条 | 已关闭。第 6.2 节与 4.5 节：仅学生可匿名；课内老师提交 `isAnonymous` / `anonymous: true` 返回 `403 ANONYMOUS_NOT_ALLOWED`。创建后不可改匿名状态。`schema.prisma` 的 `Question.isAnonymous` 注释一致。 |
| 被移除学生重回接口文案为「再次批准」，未写明不发邮件、不用邀请码 | 已关闭 | v0.3.2 第 6 条 | 已关闭（现行接口）。路径为 `POST /courses/:id/members/:userId/restore`，行为是立即恢复在籍，不发邮件、不用邀请码；仅 `removal_kind = removed` 可用，其它状态 `409 INVALID_STATE`；被移除后再用邀请码自行加入仍为 `403 MEMBER_REMOVED`；主动退出走当前有效邀请码。文档已废除 `…/approve`。文首 v0.3 对照表仍有旧措辞，单列于下表新建议，不重开本项。 |
| 性能说明未写入并发与 5xx 目标 | 已关闭 | v0.3.2 第 8 条（建议目标，非实测） | 已关闭。`api.md` 第 1.4 节与 `tech-stack.md`「实现时建议遵守的边界」均写明：高峰同时在线 300 人时，列表/详情中位数 &lt; 200 ms、P95 &lt; 500 ms，搜索 P95 &lt; 1 s 仍适用；5xx 错误率 &lt; 0.1%（5 分钟窗口，不含 4xx 与计划内维护）。标明为建议目标、非实测。 |
| Markdown 未禁止渲染 / 保存外部图片 | 已关闭 | v0.3.2 第 9 条 | 已关闭。第 6.5 节、权限文档 XSS 约定与 `database.md` 的 `questions.body`：保存时若含外链图片、`data:` 或裸 `<img>`，整次请求 `400 EXTERNAL_IMAGE_NOT_ALLOWED`（不静默剥离）；只允许本站 `attachment://`；文字 http(s) 外链可保留。 |
| 班级筛选未定义「未分班」，选具体班时未排除 `classId` 为空 | 已关闭 | v0.3.2 第 11 条 | 已关闭。`api.md` 第 6.0 节（适用于问题列表、搜索、教师/后台队列及置顶）与 `database.md` §3.6：不传或 `all` = 全部（含未分班）；具体班级 UUID = 仅该班且不含 `class_id IS NULL`；`none` 与 `unassigned` 同义，仅未分班。字面量须先识别，不得当非法 UUID。一门课同一时刻一个班级：`course_members` 单列可空 `class_id`，调班走 `PATCH /courses/:id/members/:userId`。 |
| Prisma 普通 `@@unique` 未在迁移中改为部分唯一，软删后再恢复可能冲突 | 已关闭 | 「恢复成员」、邀请码重置、邮箱唯一 | 已关闭（文档层面）。`database.md` 第 6、7 节给出完整 SQL（邮箱、邀请码、在籍成员、班级名、标签的 `WHERE deleted_at IS NULL` 部分唯一，以及 `uq_questions_accepted_answer_id`），并写明验收：软删后再恢复不得因唯一约束失败。`schema.prisma` 文件头指向上述迁移。当前仓库尚无迁移目录，属实现阶段事项：必须把第 7 节 SQL 写入同一迁移，不能只依赖 Prisma 生成的全列唯一。 |
| 管理员重置、临时密码强制改密与会话作废口径未写死 | 已关闭 | 已确认改密作废其他会话；v0.3.2 第 2、10 条 | 已关闭。老师首次登录与管理员重置均置 `mustChangePassword = true`；重置立即作废该账号全部会话（所有端、所有 `client_type`）；临时密码只在响应中出现一次、不写日志；强制改密期间仅允许改密 / 登出 / `GET /users/me`，含 `POST /auth/refresh` 一律 `403 PASSWORD_CHANGE_REQUIRED`；`POST /auth/change-password` 成功后清除标志、作废其它会话、旋转并重签当前会话，响应带回新 `accessToken`。无自助「忘记密码」接口；登录页文案「忘记密码请联系管理员重置」。 |
| 邀请码字符集未与产品字符集对齐 | 已关闭 | v0.3.2 测试遗留项 | 已关闭。`api.md` 第 1.3、5.3 节，`database.md` `join_code` 与第 7 节应用层约定，`auth-and-permissions.md`、`tech-stack.md`、`schema.prisma` 的 `Course.joinCode` 注释均为 `ABCDEFGHJKMNPQRSTUVWXYZ23456789`，至少 10 位，存储统一大写，比对前转大写。 |
| `api.md`「变更记录 v0.3」对照表仍写「被老师移除的学生不能凭邀请码自行加入，须老师再次批准」 | 建议 | v0.3.2 第 6 条 | 未关闭。该表位于 `docs/api.md` 约第 35 行，标题为「按 PRD 调整、覆盖原假设的要点」，读起来像现行口径，但现行第 5.5 节已改为「恢复成员」。请将该单元格改为「须由老师在成员管理中「恢复成员」（不发邮件、不用邀请码）」或加注已被 v0.3.1/v0.3.2 取代，避免实现或测试只读文首时沿用旧名。 |

## 抽查：已确认规则仍成立

| 抽查项 | 结果 |
| --- | --- |
| 课程隔离：非成员读/写、搜索、通知、附件均不可越权；已登录无权限统一 404 | 成立（`auth-and-permissions.md` §4.7；`api.md` 错误码约定） |
| 管理员前台按非本课成员处理；`GET /courses` 不加 `scope=all`；`GET /courses/:id` 管理员前台 404 | 成立 |
| 管理员不能被添加为课程老师或负责人；全局角色唯一（`GlobalRole` 三选一） | 成立 |
| 前台 `POST /courses` 仅老师；后台建课必须老师 `ownerId` | 成立 |
| 恢复成员路径与 `removal_kind`（`removed` vs `left`） | 成立 |
| 邀请码字符集、存大写、过期与重置旧码作废、失败限流且不泄露存在性 | 成立 |
| 一门课内同一学生同一时刻至多一个班级（可空） | 成立 |
| 未任教管理员（即管理员）访问 `GET /teacher/queue` 一律 403 | 成立 |
| 学生可达接口隐藏匿名作者（4.5）；搜索为大小写不敏感子串 | 成立 |
| 采纳：`FOR UPDATE`、后写覆盖、不能采自己写的回答、老师可采提问者自答、`ANSWER_LOCKED` | 成立 |
| 登录按邮箱与按 IP 分别 5 次 / 15 分钟；无服务端草稿 | 成立 |

## 对后续实现的提醒（非本轮文档缺口）

部分唯一索引目前只存在于文档与 schema 注释，仓库内尚无 Prisma 迁移目录。编码与出迁移时必须把 `database.md` 第 6、7 节 SQL 写入同一迁移，并验收软删后再恢复成员 / 重开邀请码 / 重用邮箱不撞唯一约束。
