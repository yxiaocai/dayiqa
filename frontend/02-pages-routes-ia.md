# 02 页面清单、路由与信息架构

- 文档版本：v0.5（对齐规则 v0.3.3、api.md v0.3.2）
- 日期：2026-11-11
- 迭代：MVP（迭代 1）
- 依据：PRD / 规则文件 **v0.3.3**、`test-cases-v0.2.md`、`/workspace/dayi-qa/backend/docs/api.md` **v0.3.2**、`reviews/frontend-review-v1.md`
- 技术栈与断点见 [01-tech-stack.md](./01-tech-stack.md)；核心页面线框见 [03-wireframes.md](./03-wireframes.md)

接口路径以 api.md v0.3.2 为准（前缀 `/api/v1`，下文写相对路径）。课内角色 `myRole`：`owner` | `teacher` | `student`。

## 1. 设计原则

- 只做响应式 Web：笔记本 + 手机浏览器为 **P0 验收**。界面中文。
- 前台内容按课程成员关系隔离。未加入、未任教的用户不能通过导航、搜索、通知或直链看到该课程标题与正文（规则 3、4、8、13；COURSE-017、QST-019、SEC-IDOR-001）。
- 课内角色为 **课程负责人**（`owner`）与 **共同授课老师**（`teacher`）（日常教学权限相同；后者不能添加/移除共同授课老师、不能删除或归档课程、不能转让负责权，规则 3）。课内学生为 `student`。不再使用旧稿「助教 / assistant」。
- 全局角色仍是学生 / 老师 / 管理员，且唯一。**管理员不能被添加为课程老师，也不能在前台开课任教**（规则 13，v0.3.2 第 4、5 条；规则 v0.3.3 接口表）。管理员只使用 `/admin`，导航不出现老师工作台，不存在「管理员同时任教」分支。管理员开课只走 `POST /admin/courses`，且必须指定一位全局 `teacher` 作为 `ownerId`；**不要**调用前台 `POST /courses`（管理员或学生调用一律 `403 FORBIDDEN`，管理员不会因此成为负责人）。指定、转让或添加管理员为课内老师时，提示并处理 `403 ADMIN_CANNOT_BE_COURSE_TEACHER`。管理员调用 `GET /teacher/queue` 一律 403。全站待办与汇总走 `GET /admin/question-queue`、`GET /admin/stats`。`GET /teacher/stats` 不在 MVP。
- 前端按角色隐藏入口只改善体验，权限以后端为准（AUTH-017）。
- 标签、匿名提问、邮件通知、登出所有端、内容审核封禁为 P1，MVP 不提供入口（PRD 功能清单）。
- 分页默认每页 20 条（规则 15，PERF-001–003）。
- 班级筛选口径（规则 3，v0.3.2 第 11 条；api.md v0.3.2 §6.0）：不传 `classId` 或传 `all` 为「全部」（含未分班与各班）；`none` 或 `unassigned`（大小写不敏感，二者同义）为「未分班」；传入具体班级 id 时不含未分班。置顶与课程内列表同一口径。适用于 `GET /questions`、`GET /courses/:courseId/questions`、`/search`、`/teacher/queue`、`/admin/question-queue`。前端筛选项仍是「全部 / 未分班 / 某班」：「全部」请求时**不传**该参数（不要传 `all`）；「未分班」传 `classId=none`。
- 被采纳后提问者仍可编辑问题正文，编辑过显示「已编辑」；删除限制不变（修订规则 5）。
- 提问与回答编辑器草稿只保存在浏览器本地（MVP 无服务端草稿接口，不要调用 `POST /drafts`）。按当前登录用户 ID 隔离；登出时清除该用户本机草稿；关闭标签或刷新但不登出仍可恢复；提交成功后清除。追问不做本地草稿（v0.3.3 第 4 条）。

## 2. 完整页面清单

| 编号 | 页面 | 路径 | MVP | 说明 |
| --- | --- | --- | --- | --- |
| P1 | 登录 / 注册 | `/login` | 是 | 同一页切换。注册仅学生，无角色选择（规则 1，AUTH-001、AUTH-002）。**不做自助找回**，登录区提示「忘记密码请联系管理员重置」（规则 1、2，产品 2026-11-10）；邮件找回为迭代 2 |
| P2 | 强制改密 / 修改密码 | `/account/password` | 是 | 老师首次登录、**或管理员重置临时密码后首次登录**均强制进入，与老师首次登录一致，未改密不可进入其它前台页（规则 1、2，AUTH-003、AUTH-021）。已登录用户也可主动改密 |
| P3 | 问题列表 | `/` | 是 | 默认跨课程流；可按课程筛选。班级筛选项为「全部」（不传 `classId`）、「未分班」（`classId=none`）、各班级（具体 id，不含未分班）（规则 3，api.md v0.3.2 §6.0） |
| P4 | 提问编辑器 | `/ask` | 是 | 须选课程；班级可选；文字 / 图片 / 代码 / 公式（规则 11）。草稿自动保存，返回可恢复。老师提问不显示匿名选项（规则 10）；MVP 对学生也不开放匿名（P1） |
| P5 | 问答详情 | `/q/[id]` | 是 | 回答、追问、点赞、采纳、官方标识、老师治理；回答编辑器同样保存草稿 |
| P6 | 编辑问题 | `/q/[id]/edit` | 是 | 仅作者。已有回答时提示「已有回答，请谨慎修改」。**被采纳后提问者仍可编辑问题正文**，编辑过显示「已编辑」；不可删除该问题或被采纳的回答（修订规则 5，QST-021、QST-022） |
| P7 | 加入课程 | `/join` | 是 | 仅全局角色为学生；凭邀请码（规则 3，COURSE-005）。邀请码字符集 `ABCDEFGHJKMNPQRSTUVWXYZ23456789`（无 I/L），至少 10 位；展示大写，输入大小写均可 |
| P8 | 通知列表 | `/notifications` | 是 | 已读 / 未读 / 软删；打码项不可跳转（规则 4、9） |
| P9 | 个人中心 | `/me` | 是 | 资料、我的提问、我的回答、已加入课程、改密与登出入口 |
| P10 | 老师工作台 | `/teacher` | 是 | 待回答队列、课程与成员入口、内容治理入口。**无统计页签** |
| P11 | 课程管理 | `/teacher/courses/[id]` | 是 | 邀请码（有效期、重置）、班级、成员、移出；对已移除学生提供「恢复成员」一键操作（`GET /courses/:id/members?includeRemoved=true` 列出 `status`/`removalKind`/`deletedAt`，再 `POST /courses/:id/members/:userId/restore` `{}`，规则 3）；仅负责人可添加（邮箱）或取消共同授课老师、转让负责权 |
| P12 | 内容治理 | `/teacher/moderation` | 是 | 本课程已隐藏 / 已软删的查看与恢复；置顶管理（最多 3 条）。也可从详情页操作后回到此列表 |
| P13 | 管理后台首页 | `/admin` | 是 | 仅管理员。登录后默认落入此页。含全站汇总（`GET /admin/stats`，不含正文）与全站未解决队列入口（`GET /admin/question-queue`）（规则 13，ADMIN-004） |
| P14 | 后台用户 | `/admin/users` | 是 | 开通老师、添加管理员、检索用户、重置临时密码（规则 1、2，ADMIN-001、AUTH-022） |
| P15 | 后台课程 | `/admin/courses` | 是 | 全站课程、后台开课（`POST /admin/courses`，必填 `ownerId`，不要调前台 `POST /courses`）、编辑课程（`PATCH /admin/courses/:id`）、添加共同授课老师、转让负责人。归档课程在前台只读，展示「课程已归档，只读」 |
| P16 | 后台内容恢复 | `/admin/content` | 是 | 隐藏 / 软删内容的查看与恢复（规则 5、13，ADMIN-006、QST-029） |

不单设 `/search`：搜索做在问题列表上，空关键词不发请求（规则 8，SRCH-005）。不单设课程前台「主页」，选课后列表即该课问题流。P1 能力（标签管理、匿名开关、审核封禁、邮件）不出现在上述页面。

## 3. 路由表

「可见角色」指**导航与页面壳是否展示**。直链仍由服务端鉴权；无权限时不泄露标题与正文，前台展示通用失败（引导登录或「无法访问」）。

全局角色：`student` / `teacher` / `admin`。课内角色：课程负责人 / 共同授课老师 / 学生成员。

| 路径 | 页面 | 可见角色 | 主要接口（均相对 `/api/v1`） |
| --- | --- | --- | --- |
| `/login` | 登录 / 注册 | 公开。已登录且无需改密时：学生/老师进列表，管理员进 `/admin`。若 `mustChangePassword` 则转到改密页。若因强制改密期间刷新导致 refresh 返回 `403 PASSWORD_CHANGE_REQUIRED`，停在本页并提示「请用临时密码重新登录后完成改密」 | `POST /auth/login`、`POST /auth/register`（忽略客户端 `role`）。Web 响应含 `user`、`accessToken`、`expiresIn`，不含 `refreshToken`。无「忘记密码」表单，展示「忘记密码请联系管理员重置」。注册失败计入限流，超出返回 `429 RATE_LIMITED`，注册页展示友好提示（可用 `Retry-After`） |
| `/account/password` | 改密 | 已登录。`mustChangePassword` 时，**除本页与登出外全部路由重定向至此**。页上提示「请勿刷新，否则需重新登录」 | `POST /auth/change-password`（`{ oldPassword, newPassword }`）。此状态下**禁止**调用 `POST /auth/refresh`（会 403）。仅可另调 `GET /users/me`、`POST /auth/logout`。原密码错误为 `400 VALIDATION_ERROR`（`details.field=oldPassword`），展示在原密码框下，不得当作 401 去刷新或清会话；新密码与原密码相同则 `details.field=newPassword`，展示在新密码框下。同一用户 15 分钟内失败 5 次后 `429 RATE_LIMITED`，页上展示限流说明（可用 `Retry-After`）。成功后用响应中的新 `accessToken` 替换内存令牌 |
| `/` | 问题列表 | 已登录的学生或老师。未登录展示空态并引导登录。**管理员不以此为首页**，导航也不强调此入口 | 列表：`GET /questions`（`courseId`、`classId`、`sort=latest\|hot\|unsolved`、分页）。`classId`：不传或 `all`=全部，`none` 或 `unassigned`=未分班，具体 id=该班且不含未分班；UI「全部」不传参数。搜索：仅当 `q` 非空时 `GET /search`（同样班级口径）。筛选项：`GET /courses`、`GET /courses/:id/classes` |
| `/ask` | 提问 | 已登录的学生或老师。**管理员不展示此入口**（不能任教、不能前台开课）。草稿只存浏览器本地（按用户 ID 隔离；登出清除；关标签/刷新未登出可恢复；提交成功清除；追问不做；无 `POST /drafts`）。老师永不展示匿名勾选（规则 10，v0.3.2 第 3 条） | `GET /courses`、`GET /courses/:id/classes`、`POST /uploads/presign`、`PUT` 预签名、`POST /uploads/:id/complete`、`POST /courses/:courseId/questions` |
| `/q/[id]` | 问答详情 | 该课成员或任课老师。未登录引导登录；非成员 `404` 口径。写回答草稿本地保存 | `GET /questions/:id`、`GET /questions/:id/answers`、评论列表与发表、`PUT/DELETE /questions/:id/vote`、`PUT/DELETE /answers/:id/vote`、`POST/DELETE /questions/:id/accepted-answer`、`PUT/DELETE /answers/:id/official`、置顶/隐藏/软删/恢复（对照表：`POST/DELETE …/pin\|hide\|restore`，完整路径以文档后半为准）、过期附件 `GET /attachments/:id/url` |
| `/q/[id]/edit` | 编辑问题 | 该问题作者。已采纳后仍可编辑问题正文（显示「已编辑」），不可删除问题或被采纳回答（修订规则 5） | `GET /questions/:id`、`PATCH /questions/:id`（非作者即使是老师也不可改正文，规则 14，QST-023）。草稿本地保存 |
| `/join` | 加入课程 | 全局角色为学生。老师、管理员不展示此入口（规则 3，COURSE-023、COURSE-025）。输入大小写均可，展示或回显统一大写 | `POST /courses/join`，请求 `{ "inviteCode" }`（可原样提交，后端比对不区分大小写）。字符集 `ABCDEFGHJKMNPQRSTUVWXYZ23456789`（无 I/L），至少 10 位 |
| `/notifications` | 通知 | 已登录，只看自己的 | `GET /notifications`、`GET /notifications/unread-count`、`POST /notifications/:id/read`、`POST /notifications/read-all`、`DELETE /notifications/:id` |
| `/me` | 个人中心 | 已登录 | `GET /users/me`、`PATCH /users/me`、`GET /users/me/questions`、`GET /users/me/answers`（仅仍是成员的课程）、`GET /courses`、`POST /auth/logout`（`credentials` + `X-Requested-With`）、`DELETE /courses/:id/members/:userId`（学生主动退出自己） |
| `/teacher` | 老师工作台 | 仅全局角色为 `teacher` 且至少任教一门课。**管理员永不展示此入口**；其调用 `GET /teacher/queue` 一律 403 | `GET /teacher/queue`（`courseId`、`classId` 遵循 6.0，默认时间升序）、`GET /courses`、`POST /courses`（**仅**全局 `teacher` 开课；管理员禁止调用，须走 `POST /admin/courses`） |
| `/teacher/courses/[id]` | 课程管理 | 该课 `owner` 或课内 `teacher`（共同授课） | `GET /courses/:id`（`myRole`）；班级：`GET/POST /courses/:id/classes`、`DELETE /classes/:id`；邀请码：`GET /courses/:id/invite-code`、`POST /courses/:id/invite-code/reset`（`{ expiresInDays }`）；成员：`GET /courses/:id/members`（默认仅在籍；老师可加 `includeRemoved=true` 以包含被老师移除的学生，不含主动退出；非本课老师传该参数为 `403 FORBIDDEN`）。条目含 `status`（`active`\|`removed`）、`removalKind`（移除时为 `removed`，在籍为 `null`）、`deletedAt`（ISO 8601，在籍为 `null`）；老师可见 `user.email`，学生不可见。`PATCH /courses/:id/members/:userId`（调班，`{ "classId" }` 或 `null`）、`DELETE /courses/:id/members/:userId`（移出）、`POST /courses/:id/members/:userId/restore`（`{}`；越权已登录为 `404 NOT_FOUND`「课程或成员不存在」，非移除状态为 `409 INVALID_STATE`）。仅负责人：`POST /courses/:id/teachers`（前台表单只传 `{ email }`，小写精确匹配；亦接受 `{ userId }` 二选一；`404 USER_NOT_FOUND` / `403 ADMIN_CANNOT_BE_COURSE_TEACHER` / `409 CONFLICT`）、`DELETE /courses/:id/teachers/:userId`（不能移除负责人）、`POST /courses/:id/owner/transfer`（`{ userId }`，仅当前共同授课老师） |
| `/teacher/moderation` | 内容治理 | 本课程老师（可带 `courseId` 查询） | 隐藏/软删列表与恢复、置顶列表；操作接口同详情页治理 |
| `/admin` | 后台首页 | 仅管理员；登录后默认页 | `GET /admin/stats`（`userCount`、`courseCount`、`questionCount`、`answerCount` 等，不含正文；可选 `from`/`to`）、`GET /admin/question-queue`（可 `courseId`/`classId`，口径同 6.0） |
| `/admin/users` | 后台用户 | 仅管理员 | `GET /admin/users`（`q`、`role`、分页）、`POST /admin/teachers`、`POST /admin/admins`、`POST /admin/users/:id/reset-password`（响应中的 `temporaryPassword` 只出现一次，界面须立即展示并提示妥善保存）。**不提供** `PATCH /users/:id/role` 或把已有账号改成另一系统角色的入口 |
| `/admin/courses` | 后台课程 | 仅管理员 | `GET /admin/courses`、`POST /admin/courses`（请求 `{ name, description?, term?, ownerId }`，**必须**填 `ownerId`，缺省 `400 VALIDATION_ERROR`；目标必须是已开通的全局 `teacher`，不能是管理员或学生）。**不要**调用前台 `POST /courses`。添加共同授课走 `POST /admin/courses/:id/teachers`（`{ email }` 或 `{ userId }` 二选一，错误码与前台相同），转让走 `POST /admin/courses/:id/owner/transfer`。不能把管理员加为课内老师（含指定负责人、转让、添加共同授课），否则 `403 ADMIN_CANNOT_BE_COURSE_TEACHER`，界面须提示「管理员不能成为课内老师」。编辑课程：`PATCH /admin/courses/:id`，请求可含 `name`、`description`、`term`、`status`（`draft` \| `active` \| `archived`），镜像前台 `PATCH /courses/:id`；响应为更新后的课程。简介为 Markdown，提交前做与提问/回答相同的外链图片整单校验；若后端返回 `400 EXTERNAL_IMAGE_NOT_ALLOWED`，原样展示 message，表单保持可编辑，不得静默剥图。`400 VALIDATION_ERROR`、`404 NOT_FOUND` 原样展示。未登录 `401 UNAUTHORIZED`；已登录但非管理员 `404 NOT_FOUND`（数据不变）。已归档后再改（含取消归档）`409 INVALID_STATE`。将状态改为归档时须确认。归档后问题列表 / 提问 / 回答 / 治理等写入口隐藏或禁用，并展示「课程已归档，只读」。全站搜索：`GET /admin/search` |
| `/admin/content` | 后台内容恢复 | 仅管理员 | `GET /admin/questions`（`status=hidden\|deleted`、`courseId`）、`POST /admin/questions/:id/restore`、`POST /admin/answers/:id/restore`、`POST /admin/comments/:id/restore`。不在前台打开课程详情（QST-029、ADMIN-006） |

另：首屏与 401 重试使用 `POST /auth/refresh`。同一标签内并发刷新（含启动 `restoreSession`）合并为一次请求；跨标签优先用 Web Locks，否则 BroadcastChannel，串行化以免碰撞（access 只在各标签内存，锁释放后其他标签仍须各自刷新）。收到 `409 REFRESH_SUPERSEDED`（旋转后 10 秒宽限）稍等 300–800ms（带抖动）再刷新一次，不得清会话或跳登录；重试仍 401 再清会话并进入 `/login`，避免循环或空白页。Web 模式 Cookie `Path=/api/v1/auth`，请求带 `credentials:'include'` 与 `X-Requested-With: fetch`，Body 不传 refresh。`POST /auth/logout` 幂等 `204`（refresh 无效亦然）；前端无论成功、401 或网络错误都清除本地登录态与该用户本地草稿。接口时间字段为 UTC ISO 8601（以 `Z` 结尾），界面按浏览器本地时区显示。登出、改密、管理员重置后旧 access 立即 `401`。

## 4. 信息架构

### 4.1 导航结构

**笔记本（≥768px）：** 顶栏品牌 + 主导航 + 通知铃铛 + 当前用户。

- 学生：问题、提问、加入课程、我的
- 老师：问题、提问、老师工作台、我的（无「加入课程」）
- 管理员：管理后台、我的（含改密与登出）。**不展示**问题、提问、加入课程、老师工作台。不存在「管理员且任教」分支（规则 13，v0.3.2 第 4、5 条）

通知铃铛始终在已登录顶栏，可下拉若干未读并跳转到 `/notifications`。

**手机（<768px）：** 顶栏仅品牌、铃铛；主导航见第 6 节底部 Tab。「加入课程」「老师工作台」「管理后台」放在「我的」内，避免底栏拥挤。

### 4.2 结构图

```mermaid
flowchart TB
  Login["/login 登录注册\n提示：忘记密码请联系管理员重置"] --> Pwd{"mustChangePassword?\n首次或管理员重置"}
  Pwd -->|是| Change["/account/password"]
  Pwd -->|否| Home["/ 问题列表"]
  Change --> Home

  Home --> Ask["/ask 提问"]
  Home --> Detail["/q/id 问答详情"]
  Home --> SearchNote["列表内搜索 q 非空才请求 /search"]
  Detail --> Edit["/q/id/edit 编辑己问"]
  Detail --> TeacherActs["置顶 / 隐藏 / 软删 / 官方 / 采纳"]

  Join["/join 邀请码加入"] --> Home
  Ntf["/notifications"] --> Detail
  Ntf --> Masked["打码通知：不可跳转"]
  Me["/me 个人中心"] --> Home
  Me --> Join
  Me --> Change

  Teacher["/teacher 待回答队列"] --> Detail
  Teacher --> TCourse["/teacher/courses/id 课程与成员"]
  Teacher --> TMod["/teacher/moderation 内容治理"]

  Admin["/admin 后台首页"] --> AUsers["/admin/users 开通老师与管理员"]
  Admin --> ACourses["/admin/courses 全站课程"]
  Admin --> AContent["/admin/content 内容恢复"]
```

主路径（PRD 核心流程）：加入或选择课程 → 提问 → 回答 → 追问（可选）→ 采纳 → 站内通知回看。

## 5. 各角色入口可见性矩阵

图例：● 展示且可进入；○ 隐藏入口，直链由服务端拒绝；— 不适用。

| 入口 | 未登录 | 学生（本课程） | 学生（非本课程） | 老师（本课程，含负责人与共同授课） | 老师（非本课程） | 管理员（未加入未任教） |
| --- | --- | --- | --- | --- | --- | --- |
| 登录 / 注册 | ● 注册仅学生 | —（已登录则离开此页） | 同左 | 同左（无注册为老师） | 同左 | 同左 |
| 问题列表 / 搜索 | ○ 引导登录，不搜索（SRCH-004） | ● 仅已加入课程 | 不得出现该课结果（SRCH-001、SRCH-003） | ● 仅任教课程 | 不得出现该课 | 前台与普通成员相同，未加入则搜不到；全站搜索只在后台（规则 8，SRCH-013） |
| 提问 | ○ | ● 本课程 | ○ | ● 本课程 | ○ | ○ 前台拒绝（规则 13） |
| 问答详情：回答 / 追问 / 点赞 | ○ | ●；不可给自己点赞；不对追问点赞（规则 12） | ○ | 同学生（点赞规则相同） | ○ | ○ |
| 采纳 | ○ | ● 仅自己的提问，且不能采纳自己写的回答（规则 6，ACCEPT-013） | ○ | ● 可代为采纳，不能采纳自己写的；可以把提问者自答采为最佳（ACCEPT-002、ACCEPT-016） | ○ | ○ 不能在前台代为采纳（ACCEPT-010） |
| 官方回答 | ○ | ○（ANS-014） | ○ | ● 可多则，不等于已采纳（规则 7，ANS-002、ANS-017） | ○ | ○（ANS-018） |
| 置顶 / 隐藏 / 软删 / 恢复 | ○ | ○ 不可对他人；自己的删除为软删且受采纳锁定（规则 5） | ○ | ● 仅本课程；置顶最多 3 条，第 4 条拒绝（QST-015、QST-024） | ○ | 前台 ○；后台内容恢复 ●（规则 5、13） |
| 编辑他人正文 | ○ | ○ | ○ | ○ 不提供该按钮（规则 14，QST-023、ANS-016） | ○ | 后台不以改写原文为主 |
| 加入课程 | ○ | ● | ●（用该课有效码加入后即成为成员） | ○ 不能以学生身份加入（COURSE-023） | ○ | ○（COURSE-025） |
| 邀请码 / 成员管理 / 恢复成员 | ○ | ○ | ○ | ● 仅本课程；添加共同授课老师与转让仅负责人 | ○ | 仅后台，不在前台代操作 |
| 老师工作台 / 待回答 | ○ | ○ | ○ | ● | ○（非任教课不出现在队列） | ○ 永不展示；直链与 `GET /teacher/queue` 均 403；全站队列走 `/admin` |
| 管理后台 | ○ | ○（ADMIN-002） | ○ | ○ | ○ | ● |
| 课程级统计 | — | — | — | MVP 不提供（规则 13，ADMIN-005；v0.3 将 `GET /teacher/stats` 列为迭代 3） | — | 后台仅全站汇总，不含正文 |

匿名、标签入口：MVP 隐藏（P1）。点赞、置顶、官方回答不发通知，界面无需「已通知」反馈（规则 9，NTF-014）。

## 6. 移动端导航方案

断点与触控原则见 01 第 3 节。手机（<768px）：

| 底栏项 | 路径 | 可见 |
| --- | --- | --- |
| 问题 | `/` | 已登录；未登录也可点，落到引导登录的列表空态 |
| 提问 | `/ask` | 已登录（无课时在页内提示先加入或请老师开课） |
| 通知 | `/notifications` | 已登录，角标为未读数；未登录隐藏或点进登录 |
| 我的 | `/me` | 未登录显示「登录」 |

「我的」内再放：加入课程（仅学生）、老师工作台（仅任课老师）、管理后台（仅管理员）、改密、登出。底栏不超过 4 项，避免 5 个图标挤压热区。

其它约定：

- 列表筛选做成可折叠的一层（课程、班级、排序），不要在首屏堆成多行桌面工具条。
- 详情主操作（点赞、采纳、写回答）保证 44px 热区；老师治理收入「更多」。
- 通知下拉在手机可改为直接进入 `/notifications`，避免窄屏被裁切。
- 吸底按钮与底栏同时出现时，内容区预留 `padding-bottom`，并加上 `safe-area-inset-bottom`。
- 编辑器方案见 01 第 5.1 节。

## 7. 移动端验收清单（P0）

与 01 第 3.3 节同一份清单，产品验收时按页面勾选：

1. 在 **360、375、390、393、414、430** 宽度下跑通：注册登录、加入课程、列表、搜索、提问（图/代码/公式）、回答追问、点赞、采纳、通知跳转、老师隐藏或置顶、管理员打开后台。768（含横屏）为必测回归。主路径无需横向滚动才能完成。
2. 空搜索不请求 `/search`，提示输入关键词（规则 8，SRCH-005）。`q` 去空白后至少 1 个字符，最长 64（v0.3）。
3. 按第 5 节隐藏无权限入口；直链失败不泄露正文。
4. 手机编辑器：编写/预览页签、相册上传、公式插入，不依赖拖拽（QST-002–004、SEC-UPLOAD）。
5. 公式与代码块不撑破布局，外链新开或安全降级（QST-028、SEC-XSS-002）。
6. 打码通知不可点击（规则 4、9，NTF-007）。
7. 微信内置浏览器记录登录刷新、上传与外链表现。
8. 键盘弹起与横竖屏时提交按钮仍可点。
9. 列表 / 详情 / 通知 / 搜索可分页、可连续使用，默认每页 20；PERF 记录实测（规则 15）。

## 8. 待确认

1. `/teacher` 与 `/teacher/moderation` 是独立路由还是工作台页签：信息架构等价，实现可合并为 `/teacher?tab=`，不改变可见性。

已闭合：课内角色 `owner` | `teacher` | `student`；`classId` 不传或 `all`=全部（UI「全部」不传参数），`none`/`unassigned`=未分班，具体 id 不含未分班；调班 `PATCH /courses/:id/members/:userId`（`{ classId }` 或 `null`），无新路径；邀请码 `GET /courses/:id/invite-code`、`POST /courses/:id/invite-code/reset { expiresInDays }`、加入 `{ inviteCode }`，字符集无 I/L、≥10 位、展示大写、输入大小写均可；成员列表 `GET /courses/:id/members?includeRemoved=true`（字段 `status`/`removalKind`/`deletedAt`，不含主动退出）；恢复成员 `POST /courses/:id/members/:userId/restore` `{}`（越权 `404 NOT_FOUND`）；负责人添加/取消共同授课 `POST /courses/:id/teachers`（`{ email }`）与 `DELETE /courses/:id/teachers/:userId`；后台添加共同授课同样接受 `{ email }` 或 `{ userId }`；管理员开课只走 `POST /admin/courses`（必填 `ownerId`），禁止前台 `POST /courses`，处理 `ADMIN_CANNOT_BE_COURSE_TEACHER`；管理接口均为 `/admin/*`，不使用 `PATCH /users/:id/role` 或前台 `scope=all`；管理员不能任教、导航无老师工作台；登录文案与强制改密（含刷新 403 回登录）维持；外链图片保存整单拒绝、渲染降级；草稿仅本地、按用户 ID 隔离、登出清除、未登出刷新可恢复、提交成功清除、无 `POST /drafts`；采纳后仍可编辑并标「已编辑」。
