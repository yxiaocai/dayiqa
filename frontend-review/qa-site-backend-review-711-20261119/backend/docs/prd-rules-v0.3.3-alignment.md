# PRD v0.3.3「接口路径与错误码」对照

> 本文为 v0.3.3 当时的对照，保留作历史。现行对照见 [`prd-rules-v1.0-alignment.md`](./prd-rules-v1.0-alignment.md)。PRD v1.0 已将原「待用户复核」条文确认为定稿。

- 规则：`/workspace/dayi-qa/prd-rules-v0.3.md`（v0.3.3）文末「接口路径与错误码」，以及同版变更说明第 2–4 条
- 文档：`/workspace/dayi-qa/backend/docs/api.md`（已升至 v0.3.3）及配套权限 / 库表说明
- 原则：路径均相对于 `/api/v1`。规则为准；不一致已直接改文档，并在本表标注「已修改」。仅措辞不同、含义相同的标为「一致」并注明。

---

## 一、规则文末对照表（11 条）

### 1. 管理员或学生在前台开课 — 一致

- **规则原文：** `POST /courses` → `403 FORBIDDEN`，不得创建课程，管理员不会成为负责人
- **文档现状：** 第 5.2 节：仅全局 `teacher`；管理员、学生一律 `403 FORBIDDEN`，管理员不会成为负责人。权限矩阵「创建课程」行相同。

### 2. 管理员在后台开课 — 一致

- **规则原文：** `POST /admin/courses`，必须带 `ownerId`。缺 `ownerId`：`400 VALIDATION_ERROR`；目标不是老师：`403 ADMIN_CANNOT_BE_COURSE_TEACHER`
- **文档现状：** 第 16 节同路径、同错误码；`ownerId` 必须是已开通的全局 `teacher`，不能是管理员或学生；管理员本人不能成为负责人。

### 3. 将管理员加为课程老师或负责人（前台或后台，含转让） — 一致（已补全前台转让错误码）

- **规则原文：** 如 `POST /courses/:id/teachers`、`POST /admin/courses/:id/teachers`、`POST /admin/courses/:id/owner/transfer` → `403 ADMIN_CANNOT_BE_COURSE_TEACHER`
- **文档现状（修改前）：** 添加共同授课（前台 / 后台）与后台转让已写该错误码。前台 `POST /courses/:id/owner/transfer` 只写「目标必须已是本课共同授课老师，因此不会是管理员」，未点名同一错误码。
- **已修改：** 第 5.6 节明确：若目标全局角色为 `admin`，返回 `403 ADMIN_CANNOT_BE_COURSE_TEACHER`（即使其不在共同授课名单，也不改用其它错误码）。`auth-and-permissions.md` §1 同步列出前台/后台 `…/teachers` 与 `…/owner/transfer`。
- **建议：** 无。规则示例未列出前台转让路径，文档已按「前台或后台，含转让」覆盖。

### 4. 恢复被移除的学生 — 一致

- **规则原文：** `POST /courses/:id/members/:userId/restore`；成功后学生直接在籍，无需邀请码或邮件
- **文档现状：** 第 5.5 节同路径、同行为；仅 `removal_kind = removed` 可用，其它状态 `409 INVALID_STATE`（规则未写该分支，属文档补充，不冲突）。

### 5. 被移除学生凭邀请码自行加入 — 一致（规则未写死路径）

- **规则原文：** 「加入课程接口」→ `403 MEMBER_REMOVED`
- **文档现状：** 加入课程路径为 `POST /courses/join`，被移除（`removal_kind = removed`）即使码有效也返回 `403 MEMBER_REMOVED`，须走「恢复成员」。

### 6. 老师提交匿名提问 — 一致（规则未写死路径）

- **规则原文：** 提问接口，`isAnonymous: true` → `403 ANONYMOUS_NOT_ALLOWED`（负责人或共同授课）
- **文档现状：** `POST /courses/:courseId/questions`；`isAnonymous` 与 `anonymous` 同义；课内老师提交 `true` 为 `403 ANONYMOUS_NOT_ALLOWED`。管理员不能任教，前台也不能以此提问。

### 7. Markdown 含外链 / `data:` / 裸 `<img>` — 一致（已收紧措辞）

- **规则原文：** 保存提问 / 回答 / 追问等 → `400 EXTERNAL_IMAGE_NOT_ALLOWED`，整单拒绝，不部分保存。变更说明第 2 条：不再允许「剥离后保存」。
- **文档现状：** 第 6.5 节适用于提问、回答、追问/评论的创建与编辑（课程描述同样适用）；错误码与整单拒绝已具备。
- **已修改：** 去掉「校验并清洗」中易被读成可剥离的「清洗」，并写明「不允许剥离后保存」。

### 8. 强制改密期间调用 refresh 或白名单外任何接口 — 一致（已与规则对齐措辞）

- **规则原文：** `403 PASSWORD_CHANGE_REQUIRED`（含 `POST /auth/refresh` 与全部业务接口）
- **文档现状：** 第 3.1 / 3.5 节与权限文档 §3.2 相同口径。
- **已修改：** 将「其它接口（含 refresh）」写为「其余接口（含 `POST /auth/refresh` 与全部业务接口）」，与规则原文一致。含义原本相同。

### 9. 强制改密期间允许的接口 — 一致

- **规则原文：** `POST /auth/change-password`、`POST /auth/logout`、`GET /users/me`，按各接口正常处理
- **文档现状：** 白名单相同；改密成功后清除 `mustChangePassword`，作废其它会话并重签当前会话。

### 10. 管理员重置密码 — 一致

- **规则原文：** `POST /admin/users/:id/reset-password`；临时密码只在该次响应中返回一次，并作废该账号全部会话
- **文档现状：** 第 16 节同路径；临时密码不写日志；`must_change_password = true`；作废全部会话（所有端、所有 `client_type`）。规则未写的禁止日志、强制改密标志，文档有补充，不冲突。

### 11. 未任教管理员访问前台教师队列 — 一致

- **规则原文：** `GET /teacher/queue` → `403 FORBIDDEN`
- **文档现状：** `GET /api/v1/teacher/queue`，管理员一律 `403 FORBIDDEN`，不返回空列表。全站队列走 `GET /admin/question-queue`。

---

## 二、v0.3.3 变更说明中未列入上表的条目

### 变更说明第 2 条（外链图片整单拒绝）

与上表第 7 条同一口径，**一致**（已收紧措辞，见上）。

### 变更说明第 3 条（强制改密白名单）

与上表第 8、9 条同一口径，**一致**（已对齐措辞，见上）。

### 变更说明第 4 条（本地草稿按用户隔离） — 原有缺漏，已修改

- **规则原文：** 本地草稿按当前登录用户 ID 隔离。登出时清除本机上该用户的草稿，避免共享设备泄露。关闭标签或刷新但不登出时仍可恢复。提交成功后仍清除。
- **文档现状（修改前）：** 第 17 节已写明无服务端草稿、提交成功后清除、刷新可恢复；未写按用户 ID 隔离，也未写登出时清除。
- **已修改：** `api.md` 第 17 节第 7 条、`tech-stack.md` 边界补上：按当前登录用户 ID 隔离；登出清除该用户在本机的草稿；关闭标签或刷新但不登出仍可恢复；提交成功后仍清除。追问不做本地草稿。后端仍无 `POST /drafts`。

---

## 三、迁移提醒

`database.md` 第 7 节**已写明**：「部分唯一索引必须写进同一份迁移，不能只靠 Prisma 全列唯一。」（本轮核对时补上这句原话；原先已要求把部分唯一 SQL 写进同一迁移并先 `DROP` Prisma 全列唯一，含义相同。）第 6、7 节仍保留完整 SQL。当前仓库尚无迁移目录，属实现阶段事项。

---

## 四、本轮为对齐规则而改动的文档点

1. 文首 v0.3 对照表及 5.5 节现行描述：改口为「恢复成员」，不再把「再次批准 / 重新邀请 / approve」当作现行接口。
2. 前台 `POST /courses/:id/owner/transfer`：目标为管理员时明确 `403 ADMIN_CANNOT_BE_COURSE_TEACHER`。
3. 外链图片：去掉「清洗」歧义，写明不允许剥离后保存。
4. 强制改密：明示「全部业务接口」亦为 `403 PASSWORD_CHANGE_REQUIRED`。
5. 本地草稿：按用户 ID 隔离，登出清除（规则第 4 条）。
6. `database.md` 第 7 节补上「部分唯一索引必须写进同一份迁移，不能只靠 Prisma 全列唯一」。

路径、方法、稳定错误码与规则表无冲突；以上为补全或措辞收紧。

---

## 五、结论

可以开始实现。实现时请以本版 `api.md` / `database.md` 为准，并把第 7 节部分唯一索引写入同一份迁移。PRD v0.3.3 增补仍标注「待用户复核」，复核改判时再回写文档。
