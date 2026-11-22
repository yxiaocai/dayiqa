# 数据库设计（v1.0）

技术栈：PostgreSQL 16 + Prisma。主键 UUID（`gen_random_uuid()`），时间 `TIMESTAMPTZ`，业务表软删除（`deleted_at`）。判定依据为 PRD v1.0（定稿，已确认）及验收意见。纳入班级、附件 `course_id`、多端会话，以及邀请码字符集、一门课一班、采纳部分唯一索引等收口。原「待用户复核」条文已全部确认为现行规则。

---

## 1. ER 图

```mermaid
erDiagram
    users ||--o{ courses : "创建 / 负责"
    users ||--o{ course_members : "加入或任教"
    courses ||--o{ course_members : "拥有成员"
    courses ||--o{ classes : "下设班级"
    classes ||--o{ course_members : "分班"
    courses ||--o{ questions : "包含"
    classes ||--o{ questions : "筛选归属"
    courses ||--o{ tags : "拥有标签"
    courses ||--o{ attachments : "所属课程"
    users ||--o{ questions : "提问"
    users ||--o{ answers : "作答"
    users ||--o{ comments : "追问"
    users ||--o{ votes : "点赞"
    users ||--o{ notifications : "接收"
    users ||--o{ attachments : "上传"
    users ||--o{ refresh_tokens : "持有"
    questions ||--o{ answers : "被回答"
    questions |o--o| answers : "采纳回答"
    questions ||--o{ comments : "被追问"
    answers ||--o{ comments : "被追问"
    comments ||--o{ comments : "回复"
    questions ||--o{ question_tags : "打标签"
    tags ||--o{ question_tags : "用于"

    users {
        uuid id PK
        varchar email UK
        varchar password_hash
        varchar display_name
        enum role
        boolean must_change_password
        varchar wechat_openid
        varchar wechat_unionid
        timestamptz deleted_at
    }
    courses {
        uuid id PK
        varchar name
        varchar join_code UK
        timestamptz join_code_expires_at
        enum status
        uuid owner_id FK
        uuid created_by_id FK
        timestamptz deleted_at
    }
    classes {
        uuid id PK
        uuid course_id FK
        varchar name
        timestamptz deleted_at
    }
    course_members {
        uuid id PK
        uuid course_id FK
        uuid user_id FK
        uuid class_id FK
        enum role
        enum removal_kind
        timestamptz deleted_at
    }
    questions {
        uuid id PK
        uuid course_id FK
        uuid class_id FK
        uuid author_id FK
        varchar title
        enum status
        uuid accepted_answer_id FK
        boolean is_anonymous
        timestamptz pinned_at
        timestamptz last_activity_at
        timestamptz edited_at
        timestamptz deleted_at
    }
    answers {
        uuid id PK
        uuid question_id FK
        uuid author_id FK
        boolean is_official
        timestamptz hidden_at
        timestamptz deleted_at
    }
    comments {
        uuid id PK
        uuid author_id FK
        uuid question_id FK
        uuid answer_id FK
        uuid parent_id FK
        timestamptz hidden_at
        timestamptz deleted_at
    }
    refresh_tokens {
        uuid id PK
        uuid user_id FK
        varchar token_hash UK
        enum client_type
        timestamptz expires_at
        timestamptz revoked_at
    }
```

`tags` / `question_tags` / `votes` / `notifications` / `attachments` 关系与 v0.2 相同，字段见下节。附件还外键到 `courses`。

---

## 2. 枚举

| 枚举 | 取值 | 说明 |
| --- | --- | --- |
| `global_role` | `student` / `teacher` / `admin` | 一个账号只有一个全局角色。注册只能是 student。管理员不能写入任何课程的 `owner_id` 或课内 `teacher` 成员。 |
| `course_status` | `draft` / `active` / `archived` | 归档后只读。 |
| `course_role` | `student` / `teacher` | 课内角色。**课程负责人**用 `courses.owner_id` 标识，负责人和共同授课老师在成员表中都是 `teacher`。接口上的 `myRole=owner` 由 `userId === ownerId` 计算。 |
| `question_status` | `open` / `answered` / `closed` / `hidden` | 采纳后为 `answered`。隐藏用本状态；软删走 `deleted_at`。 |
| `vote_target_type` | `question` / `answer` | 不对评论点赞。 |
| `notification_type` | `new_answer` / `new_comment` / `answer_accepted` / `acceptance_changed` / `acceptance_revoked` / `member_removed` | 与 PRD 规则 9 对齐。 |
| `attachment_status` | `pending` / `ready` / `attached` / `aborted` | `complete` 后为 `ready`，挂到内容后为 `attached`。 |
| `client_type` | `web` / `miniprogram` / `app` | 会话模式，禁止跨模式使用 refresh。 |
| `removal_kind` | `left` / `removed` | 仅在成员软删后有值：主动退出 vs 被老师移除。在籍时为 NULL。 |

---

## 3. 表结构要点

以下「部分唯一」指 `CREATE UNIQUE INDEX … WHERE deleted_at IS NULL`，须在迁移中把 Prisma 普通唯一改掉。

### 3.1 `users`

| 字段 | 类型 | 约束 | 说明 |
| --- | --- | --- | --- |
| `id` | UUID | PK | |
| `email` | VARCHAR(255) | 部分唯一，NOT NULL | 存储前转小写。 |
| `password_hash` | VARCHAR(255) | NOT NULL | argon2id。 |
| `display_name` | VARCHAR(20) | NOT NULL | 2–20 字，应用层硬校验。 |
| `avatar_url` | VARCHAR(512) | 可空 | |
| `role` | `global_role` | NOT NULL，默认 student | |
| `bio` | VARCHAR(500) | 可空 | |
| `must_change_password` | BOOLEAN | 默认 false | 老师首次登录或后台重置密码后为 true。为 true 时仅允许改密、登出、`GET /users/me`。 |
| `password_changed_at` | TIMESTAMPTZ | 可空 | |
| `email_verified_at` / `last_login_at` | TIMESTAMPTZ | 可空 | MVP 不强制验邮。 |
| `wechat_openid` / `wechat_unionid` | VARCHAR(64) | 可空 | **预留，MVP 不读写**。上线微信登录时再加部分唯一。 |
| `created_at` / `updated_at` / `deleted_at` | TIMESTAMPTZ | | |

索引：`role`、`deleted_at`、openid/unionid。

### 3.2 `refresh_tokens`

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `family_id` | UUID NOT NULL | **会话（设备登录）标识**，同一会话的 refresh 在轮换前后保持不变；登录 / 注册时生成。access JWT 的 `sid` 即此值。用途：① 改密要「保留当前会话、吊销其它会话」，小程序改密请求体里没有 refresh，必须靠 access 里的 `sid` 识别当前会话；② 复用检测按会话 / 用户归并。索引 `idx_refresh_tokens_family`。实现阶段新增（PRD v1.0.4 第 8 条已认可）。 |
| `token_hash` | VARCHAR(64) 唯一 | 只存 SHA-256。明文：Web 只放 Cookie，小程序只放响应体。 |
| `client_type` | `client_type` NOT NULL | 与签发时的 `X-Client-Type` 一致。 |
| `expires_at` | TIMESTAMPTZ | 签发后 7 天。 |
| `revoked_at` | TIMESTAMPTZ 可空 | 吊销时间。**对 `rotated` 来说它就是「旋转时刻」**，refresh 并发宽限（旋转后 ≤ 10.000 秒返回 `409 REFRESH_SUPERSEDED`，> 10 秒按复用）以它为准，由服务端时钟写入。 |
| `revoked_reason` | VARCHAR(16) 可空 | 吊销原因：`rotated`（被正常轮换掉）/ `logout`（登出）/ `password`（改密作废其它会话）/ `admin`（管理员重置密码）/ `reuse`（复用检测吊销）。**宽限与复用检测只针对 `rotated`**：已被轮换的 token 在宽限内再次出现 → 409，不吊销；超过宽限 → 复用，吊销该用户全部会话（原因记 `reuse`）。登出 / 改密 / 重置吊销的 token 再出现只是失效（`401 INVALID_REFRESH_TOKEN`），不触发复用吊销，也不给宽限——否则改密后旧设备的陈旧 token 会误伤当前会话。实现阶段新增（PRD v1.0.4 第 8 条已认可）。 |

用户自己改密（含强制改密）：吊销该用户除「当前这次改密会话」外的全部 refresh。管理员后台重置密码：吊销该用户**全部** refresh。索引：`(user_id, expires_at)`、`(user_id, client_type)`、`(family_id)`。

宽限秒数为服务端配置 `REFRESH_GRACE_SECONDS`（默认 10，PRD v1.0.5）。

### 3.3 `courses`

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `name` | VARCHAR(60) | 2–60 字。 |
| `join_code` | VARCHAR(16) 部分唯一 | 系统生成，字符集 **`ABCDEFGHJKMNPQRSTUVWXYZ23456789`**，至少 10 位；**必须存大写**，比对前将输入转大写（不区分大小写）。 |
| `join_code_expires_at` | TIMESTAMPTZ NOT NULL | 默认签发后 7 天，老师可改；过期立即失效。重置时换新码并更新本字段，旧码作废。 |
| `owner_id` | UUID NOT NULL → users | 课程负责人，必须是全局 `teacher`，不能是管理员。转让时更新。课程不能处于零老师；转让前不能去掉负责人。 |
| `created_by_id` | UUID NOT NULL | 创建者，通常最初等于 `owner_id`。 |
| `status` | `course_status` | 默认 draft。 |

### 3.4 `classes`

`id, course_id, name(VARCHAR 40), created_at, deleted_at`。部分唯一 `(course_id, name)`；冗余唯一 `(id, course_id)` 供复合外键。软删班级时把成员与问题的 `class_id` 置空。班级只做筛选，不做可见性隔离。

### 3.5 `course_members`

| 字段 | 说明 |
| --- | --- |
| `class_id` | 可空，**单列**。复合外键 `(class_id, course_id) → classes(id, course_id)`。一门课里一名学生同一时刻只属于一个班级（或未分班）：没有「学生—班级」多对多，调班即覆盖本列。接口：`PATCH /courses/:id/members/:userId`，`{ "classId" }` 或 `null`。 |
| `role` | `student` 或 `teacher`。共同授课与负责人在本列都是 `teacher`。 |
| `removal_kind` | 在籍为 NULL；主动退出 `left`（可用当前有效邀请码再加入）；被老师移除 `removed`（不能凭邀请码自行加入，须老师调用「恢复成员」直接恢复在籍）。 |
| `deleted_at` | 离开后软删。历史内容不硬删。老师「恢复成员」或主动退出后再用邀请码加入时，恢复同一行并清空 `removal_kind`。 |

部分唯一 `(course_id, user_id) WHERE deleted_at IS NULL`。注意：恢复成员或再加入是恢复同一逻辑成员行，不要插第二条在籍行。

### 3.6 `questions`

相对既有字段，新增/强调：

| 字段 | 说明 |
| --- | --- |
| `class_id` | 可空，复合外键保证与 `course_id` 同课。 |
| `title` | VARCHAR(80)，应用层 5–80 字。 |
| `body` | TEXT，最多 10,000 字；Markdown 中图片只允许 `attachment://<id>`，保存时拒绝外链 / `data:` / 裸 `<img>`。 |
| `accepted_answer_id` | 可空唯一，采纳的单一数据源。`ON DELETE SET NULL`。 |
| `is_anonymous` | 创建后不可改。仅学生提问可为 true；老师提交 true 须在应用层拒绝。 |
| `pinned_at` | 可空。非空即置顶。每课最多 3 条（应用层对课程行加锁后计数，第 4 条拒绝）。 |
| `last_activity_at` | 提问、新回答、新追问时更新。课程内非置顶排序用它。 |
| `edited_at` | 作者改过标题或正文则记录，用于接口返回与前台「已编辑」标记。已被采纳后提问者仍可改正文并更新本字段。MVP **不**另建编辑历史表。 |
| 计数 | `view_count` / `vote_count` / `answer_count` / `comment_count`，事务内维护，`>= 0`。**`answer_count`、`comment_count` 只统计未隐藏（`hidden_at IS NULL`）且未软删（`deleted_at IS NULL`）的回答与追问**，所有查看者相同、不按查看者区分（PRD v1.0.7 第 8 条）；隐藏或软删时减一，取消隐藏或恢复时加一，重复操作不重复计数；热度分用同一计数。回答表的 `comment_count` 同口径。 |

索引：`(course_id, created_at desc)`、`(course_id, status)`、`(course_id, last_activity_at desc)`、`(course_id, pinned_at)`、`(class_id, created_at desc)`、`(author_id, created_at desc)`；另建议部分索引给教师队列：`(course_id, created_at ASC) WHERE deleted_at IS NULL AND status = 'open' AND accepted_answer_id IS NULL`。

**未解决：** `status = 'open'` 且 `accepted_answer_id IS NULL` 且未软删。

列表 / 搜索 / 教师待办 / 后台队列（含置顶）的 `classId` 过滤：不传或 `all` = 全部；具体班级 UUID = 仅该班（**不含** `class_id IS NULL`）；`classId=none` 或 `unassigned` = 仅未分班（`class_id IS NULL`）。

**采纳唯一与并发：** 见第 6 节（单列天然唯一 + 部分唯一索引 + `FOR UPDATE` 后写覆盖）。隐藏或软删已采纳回答时，同一事务将本字段置空并改 `status`。

### 3.7 `answers`

| 字段 | 说明 |
| --- | --- |
| `is_official` | 官方标识，可多则，不等于已采纳。取消任教不自动清除。 |
| `hidden_at` | 隐藏（与软删 `deleted_at` 分开）。已采纳回答被老师隐藏/软删时先取消采纳。作者不得自行编辑或软删已采纳回答（应用层拒绝，不要靠删行来绕过）。 |
| `body` | 最多 10,000 字。 |

### 3.8 `comments`

互斥 CHECK：`question_id` 与 `answer_id` 必须且只能一个非空（写在 SQL 迁移）。`parent_id` 可选，接口最多两级。`hidden_at` 同回答。正文最多 2,000 字。

### 3.9 `tags` / `question_tags`

标签按课程隔离。接口参数 `tag` 传 `tags.id`。P1 功能，表先建好。部分唯一 `(course_id, slug)`。

### 3.10 `votes`

唯一 `(user_id, target_type, target_id)`。取消即删行。应用层禁止给自己的目标点赞。不存「点赞用户列表」的对外查询。

### 3.11 `notifications`

在既有字段上增加可空 `course_id`，便于离开课程后批量按课打码（读取时仍以当前权限为准，即使 payload 里有标题也不要下发给无权者）。打码在 API 读取层做，不必物理改写所有历史行（也可异步改写 payload 作双保险）。索引：`(recipient_id, created_at desc)`、`course_id`。

### 3.12 `attachments`

| 字段 | 说明 |
| --- | --- |
| `course_id` | NOT NULL，申请预签名时写入，须为该课成员。 |
| `object_key` | 唯一，服务端生成。 |
| `original_name` / `mime_type` / `size_bytes` | 对应接口 `filename` / `contentType` / `size`。 |
| `status` | 默认 `pending`；`HEAD` 校验通过后 `ready`；挂到内容后 `attached`。 |
| `target_type` / `target_id` | 成对可空。`complete` 请求体为 `{}`，此时仍为空。 |

`pending` 且超过 24 小时由任务清理。限制（应用层硬校验）：仅 jpeg/png/webp/gif，单张 ≤ 5 MB，单篇最多 9 张，禁 SVG；MIME + 文件头双检。签名 GET URL **不入库**，按权限现场签发，1 小时有效。

---

## 4. 软删除、可见性与离开课程

1. 普通查询默认 `deleted_at IS NULL`。隐藏内容用 `status=hidden` 或 `hidden_at`，不是软删。
2. 软删后：普通成员（含作者）前台不可见、不可搜索、通知不可点进正文。本课程老师在教师管理入口查看并恢复；管理员只在管理后台查看并恢复。
3. 隐藏后：其他学生不可见、默认搜索不返回；作者与本课程老师前台可见。
4. 离开课程（`left` 或 `removed`）：该用户前台不能再进该课、看不到自己在该课的历史；`GET /users/me/questions|answers` 不含这些课。在籍成员仍看见历史，作者为原昵称，不改为「已退出成员」，不硬删。
5. 唯一约束用部分唯一，便于邮箱、邀请码、班级名、在籍成员重用。
6. 置顶第 4 条拒绝，不变原 3 条；对课程行加锁再数 `pinned_at IS NOT NULL AND deleted_at IS NULL`。

---

## 5. 全文检索

MVP 只搜问题 `title`、`body`（`GET /search`，`q` 必填），可用 `courseId`、`classId`、`tag`（标签 id）过滤，且不得越出调用者已加入或任教的课程。

**采用 `pg_trgm`：** 官方镜像即可，对课内数千级题量足够。MVP 验收以大小写不敏感的**子串匹配**为准，不规定特定中文分词器；`pg_trgm` / `ILIKE` 均可。`zhparser` 分词更好但要定制镜像，留作后续。迁移中：

```sql
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX idx_questions_title_trgm ON questions USING gin (title gin_trgm_ops) WHERE deleted_at IS NULL;
CREATE INDEX idx_questions_body_trgm  ON questions USING gin (body  gin_trgm_ops) WHERE deleted_at IS NULL;
```

（不再为回答正文建默认搜索索引。）

---

## 6. 计数、hot、首次响应、采纳锁

计数事务内维护，可定期对账。

**hot**（见 api.md 第 6 节公式），查询时计算，不落库。

**首次响应**（迭代 3 统计用）：该问题下，由本课程负责人或共同授课老师发表的、未软删的最早一条回答或评论（含挂在该回答下的评论）的时间。平均只统计已响应的问题；没有则为 `null`。`solvedRate` 为 0–1 小数。

**采纳唯一与并发（`questions.accepted_answer_id`）：**

本设计不把「是否已采纳」做成回答表上的 `is_accepted` 标志（因此不使用 `UNIQUE (question_id) WHERE is_accepted`），而以问题表单列 `accepted_answer_id` 为唯一数据源。

1. **单列天然唯一（一题最多一条）：** `questions` 一行只有一个 `accepted_answer_id`，一题在任意时刻最多指向一条回答。
2. **部分唯一索引（同一回答不能被两题同时采纳）：** Prisma `@unique` 会生成全列唯一（PostgreSQL 允许多个 NULL）。迁移中改为部分唯一：

```sql
-- 若 Prisma 已生成 questions_accepted_answer_id_key，先去掉再重建
DROP INDEX IF EXISTS questions_accepted_answer_id_key;

CREATE UNIQUE INDEX uq_questions_accepted_answer_id
  ON questions (accepted_answer_id)
  WHERE accepted_answer_id IS NOT NULL;
```

软删问题若仍占用该索引，取消采纳或先将 `accepted_answer_id` 置空后再软删，以免已删题挡住其它题采纳同一回答。不把 `deleted_at IS NULL` 写进该索引条件，避免软删行与在籍行同时指向同一回答。

3. **并发写入（后写覆盖）：** 必须先锁问题行，再更新。产品策略是后写覆盖，改采纳不得附加 `accepted_answer_id IS NULL` 条件。

```sql
BEGIN;

SELECT id, accepted_answer_id
  FROM questions
 WHERE id = $question_id
   AND deleted_at IS NULL
   FOR UPDATE;

-- 校验 $answer_id 属于本题、未软删、非自己给自己采纳等，然后：
UPDATE questions
   SET accepted_answer_id = $answer_id,
       status = 'answered',
       updated_at = now()
 WHERE id = $question_id
   AND deleted_at IS NULL;

COMMIT;
```

关于 `UPDATE … WHERE accepted_answer_id IS NULL`：这只适合「仅当尚无采纳才写入」的首次采纳辅助检测（无行锁时第二次并发影响行数为 0）。它**不能**替代 `FOR UPDATE`，也**不能**用于改采纳（会把合法覆盖误判为失败）。本设计首次采纳与改采纳统一走上面的行锁 + 无条件写入（仍受单列与部分唯一索引约束）。

取消采纳：

```sql
UPDATE questions
   SET accepted_answer_id = NULL,
       status = 'open',
       updated_at = now()
 WHERE id = $question_id
   AND deleted_at IS NULL;
```

（同样须先 `FOR UPDATE`。）

---

## 7. Prisma 与手工迁移

表、枚举、外键、BTree 索引由 `prisma/schema.prisma` 生成。**部分唯一索引必须写进同一份迁移，不能只靠 Prisma 全列唯一。** 以下部分唯一、评论互斥 CHECK、计数 `>= 0`、GIN trigram、教师队列部分索引、openid 部分唯一，均写在同一迁移的手工 SQL 中（Prisma 若已生成对应全列唯一，须先 `DROP` 再按下列条件重建）。`classes (id, course_id)` 冗余唯一及复合外键已在 schema 中，用于保证 `class_id` 与 `course_id` 同课。

验收要求：软删后再恢复（邮箱、邀请码、在籍成员、班级名、标签）不得因唯一冲突失败——这正是「部分唯一」而非全列唯一的原因。示例 SQL：

```sql
-- 邮箱、邀请码、在籍成员、班级名、标签（软删后可重用）
CREATE UNIQUE INDEX uq_users_email_active
  ON users (email) WHERE deleted_at IS NULL;

CREATE UNIQUE INDEX uq_courses_join_code_active
  ON courses (join_code) WHERE deleted_at IS NULL;

CREATE UNIQUE INDEX uq_course_members_course_user_active
  ON course_members (course_id, user_id) WHERE deleted_at IS NULL;

CREATE UNIQUE INDEX uq_classes_course_name_active
  ON classes (course_id, name) WHERE deleted_at IS NULL;

CREATE UNIQUE INDEX uq_tags_course_slug_active
  ON tags (course_id, slug) WHERE deleted_at IS NULL;

-- 采纳：见第 6 节 uq_questions_accepted_answer_id

-- 教师待办
CREATE INDEX idx_questions_teacher_queue
  ON questions (course_id, created_at ASC)
  WHERE deleted_at IS NULL AND status = 'open' AND accepted_answer_id IS NULL;

-- 评论互斥（示例）
ALTER TABLE comments
  ADD CONSTRAINT comments_target_xor
  CHECK (
    (question_id IS NOT NULL AND answer_id IS NULL)
    OR (question_id IS NULL AND answer_id IS NOT NULL)
  );
```

邀请码应用层须保证字符集为 `ABCDEFGHJKMNPQRSTUVWXYZ23456789`、长度 ≥ 10，写入前转大写。
