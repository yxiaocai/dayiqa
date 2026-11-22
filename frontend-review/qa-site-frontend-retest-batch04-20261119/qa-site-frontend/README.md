# 师生答疑网站前端 v0.3.3

Next.js App Router + React + TypeScript + Tailwind CSS。默认走 mock 数据；页面只依赖 `src/lib/api`，切换真实后端无需改页面。

对照文档：

- 接口：`/workspace/dayi-qa/backend/docs/api.md`（v0.3.3 / 以仓库当前版本为准）
- 业务规则：`/workspace/dayi-qa/prd-rules-v1.0.md`
- 设计：`/workspace/dayi-qa/frontend/`（01–03、review-v1-response.md）

## 快速开始

```bash
npm install
npm run dev
```

打开 [http://localhost:3000](http://localhost:3000)。`npm run build && npm start` 用于生产构建。

## 路由

| 路径 | 说明 |
| --- | --- |
| `/` | 问题列表（学生 / 老师）。`classId` 不传=全部，`none`=未分班。空关键词不调用 `/search` |
| `/ask` | 提问（学生 / 老师）。仅学生可见匿名选项。本地草稿 |
| `/q/[id]` | 问答详情：采纳、官方回答、置顶/隐藏、已编辑。回答编辑器有本地草稿；追问无草稿 |
| `/q/[id]/edit` | 提问者编辑标题与正文（采纳后也可）。已有回答时提示谨慎修改 |
| `/teacher` | 老师工作台：待回答队列、建课入口。无统计页签。仅全局老师 |
| `/teacher/courses/[id]` | 邀请码、班级、成员（`includeRemoved=true`）、调班、恢复成员；仅负责人添加/取消共同授课老师、转让负责权 |
| `/teacher/moderation` | 本课隐藏 / 软删 / 置顶治理：问题、回答、追问三个分区（回答/追问 hide、unhide、restore 目前仅 Mock，后端问答模块未实现） |
| `/admin` | 管理后台首页：`GET /admin/stats`、`GET /admin/question-queue`。管理员登录后默认进入 |
| `/admin/users` | 开通老师/管理员；`POST /admin/users/:id/reset-password`，临时密码只展示一次 |
| `/admin/courses` | 全站课程；`POST /admin/courses` 必须指定 `ownerId`（老师） |
| `/admin/content` | 隐藏/软删恢复（`/admin/questions/:id/restore` 等） |
| `/join` | 学生凭邀请码加入：`POST /courses/join` `{ inviteCode }` |
| `/notifications` | 通知列表 |
| `/account/password` | 修改密码。强制改密时提示「请勿刷新，否则需重新登录」 |
| `/me` | 个人中心 |
| `/login` | 登录。文案「忘记密码请联系管理员重置」，无自助找回表单 |

管理员前台不展示问题列表、提问、加入课程、老师工作台，不调用 `GET /teacher/queue`。

## 演示账号

| 角色 | 邮箱 | 密码 |
| --- | --- | --- |
| 学生 | li@example.com / zhang@example.com / chen@example.com | student123 |
| 老师 | wang@example.com / liu@example.com | teacher123 |
| 老师（须改密） | zhao@example.com | Temp1234 |
| 管理员 | admin@example.com | admin1234 |

## 会话与强制改密

- access token 与当前用户只存在内存，**不写 localStorage**。
- refresh 为 HttpOnly Cookie，`Path=/api/v1/auth`。仅 `refresh` / `logout` 带 Cookie 与 `X-Requested-With: fetch`。
- 全部认证接口走 `/api/v1/auth`。`login` / `refresh` / `change-password` 响应含 `{ user, accessToken, expiresIn }`。
- 同一标签内并发 refresh（含启动恢复会话）合并为一次；跨标签用 Web Locks（否则 BroadcastChannel）串行化。`409 REFRESH_SUPERSEDED` 稍等 300–800ms 后再刷新一次，不因此清会话；重试仍 401 再清会话并进 `/login`。
- `user.mustChangePassword === true` 时，除 `POST /auth/change-password`、`POST /auth/logout`、`GET /users/me` 外，其它接口（含 `POST /auth/refresh`）返回 `403 PASSWORD_CHANGE_REQUIRED`。
- 前端在 api 层统一拦截该错误码：**不走 401 刷新重试**。内存中仍有 access token 则跳 `/account/password`；无会话（含启动时 refresh 403）则清空会话并跳 `/login?reason=password-change`，提示「请用临时密码重新登录后完成改密」。
- 改密：原密码错误 / 新密码与原密码相同为 `400 VALIDATION_ERROR`（`details` 指向 `oldPassword` 或 `newPassword`），展示在对应输入框下，不触发刷新或登出。`429 RATE_LIMITED` 展示限流（可用 `Retry-After`）。成功后用响应里的新 `accessToken` 替换内存令牌。管理员进 `/admin`，其他角色进 `/`。
- `POST /auth/logout` 幂等 204。无论成功、401 或网络错误，都清除本地登录态与该用户草稿。
- 时间字段为 UTC（`…Z`），界面按浏览器本地时区显示。
- 登出、改密、管理员重置后，旧 access 立即 401；先刷新一次，失败则清会话进 `/login`，避免循环或空白页。
- 注册遇 `429 RATE_LIMITED` 时在注册页展示友好提示。

## 本地草稿（无服务端草稿接口）

- 仅提问、回答、编辑问题使用 `localStorage`，key 为 `qa-site.draft:<userId>:<scope>`，只存文本与 attachment id，**不存 token**。
- 按当前登录用户 ID 隔离；3 秒防抖 + `visibilitychange` / `pagehide` 保存。
- 顶部提示条可「恢复草稿」或「放弃」。提交成功后清除该条。
- **登出时只清除该用户**在本机的草稿，不影响其他用户。关闭标签或刷新（未登出）仍可恢复。
- 追问不做草稿。

## 其它约定

- Markdown：`rehype-sanitize` + 代码高亮。只渲染 `attachment://` 与附件数组中的图片；外链图降为链接/占位。提交前若检测到外链图则**整单拦截**，不静默剥图；若后端返回 `400 EXTERNAL_IMAGE_NOT_ALLOWED`，原样展示错误，正文保持可改。
- 班级筛选请求：全部=不传 `classId`，未分班=`classId=none`（服务端亦接受 `unassigned`），具体 id=该班且不含未分班。列表、搜索、教师队列、后台队列同一口径。
- 邀请码：`GET /courses/:id/invite-code`，`POST /courses/:id/invite-code/reset` `{ expiresInDays }`，加入 `{ inviteCode }`。字符集 `ABCDEFGHJKMNPQRSTUVWXYZ23456789`，至少 10 位，界面大写，输入不区分大小写。
- 成员列表：`GET /courses/:id/members`，老师可加 `includeRemoved=true`（仅被老师移除的学生，不含主动退出）。字段 `status`（`active`\|`removed`）、`removalKind`（`removed` 或 `null`）、`deletedAt`（在籍为 `null`）。非本课老师传该参数为 `403`。老师可见成员邮箱。
- 恢复成员：`POST /courses/:id/members/:userId/restore` `{}`。未登录 `401`；已登录但不是本课老师为 `404 NOT_FOUND`（展示「课程或成员不存在」，不展示权限不足）；非移除状态 `409 INVALID_STATE`。主动退出者不在列表中，须用当前有效邀请码加入。
- 调班：`PATCH /courses/:id/members/:userId` `{ classId }` 或 `{ classId: null }`。
- 共同授课：仅负责人 `POST /courses/:id/teachers`（前台只传 `{ email }`）与 `DELETE /courses/:id/teachers/:userId`。后台 `POST /admin/courses/:id/teachers` 接受 `{ email }` 或 `{ userId }`。错误码 `404 USER_NOT_FOUND`、`403 ADMIN_CANNOT_BE_COURSE_TEACHER`、`409 CONFLICT`。
- 转让负责权：`POST /courses/:id/owner/transfer`；目标若为管理员，`403 ADMIN_CANNOT_BE_COURSE_TEACHER`，提示「管理员不能成为课内老师」，候选列表排除管理员。
- 管理员开课：`POST /admin/courses`，必填 `ownerId`（全局老师）。不要调用前台 `POST /courses`。
- 课内角色：`owner` \| `teacher` \| `student`。移动端底栏热区 ≥44px，主路径不依赖 hover；布局在 360–430px 宽度避免横向溢出。

## Mock 与切换后端

- `NEXT_PUBLIC_USE_MOCK` 默认不为 `false` 时走 `src/mocks`。mock 用 `sessionStorage`（`qa-site.mock-refresh`）模拟 refresh cookie，仅限 mock。
- 切换真实后端：复制 `.env.example` 为 `.env.local`，设 `NEXT_PUBLIC_USE_MOCK=false`、`NEXT_PUBLIC_API_BASE_URL=/api/v1`、`BACKEND_ORIGIN`（如 `http://localhost:3001`）。Next.js 将 `/api/v1` 反代到后端，以便 Cookie 种在同源。

## 检查脚本

| 命令 | 内容 |
| --- | --- |
| `npm run check:markdown` | 读取 `/workspace/dayi-qa/shared/markdown-image-cases.json`（或仓库副本 `scripts/fixtures/`）逐条断言外链图片校验，并检查 `MarkdownViewer` 不渲染出真实 `<img>` |
| `npm run check:katex` | KaTeX `trust:false` 回归：`\includegraphics`、`\href`、`\url`、`\htmlClass`、`\htmlData` 不产生 `<img`、`href=`、外链属性 |
| `npm run check:moderation` | hide、unhide、restore 与 includeDeleted、计数、隐藏/软删问题的 Mock 行为（权限、归档、幂等、取消采纳、可见性） |
| `npm run check:rule15` | 规则第 15 条：不能采纳自己的回答、草稿/已关闭不能创建内容、软删 hide/unhide、课程状态迁移与关闭/重开（15.8）、隐藏期间 PATCH status 权限边界（15.9）、采纳通知生成与读取打码 |
| `npm run check:notify-search` | 15.6 通知补齐与搜索：DELETE 回答、new_comment 接收人、读取打码与匿名、GET /search 范围与错误（Mock 回归，非真实联调） |
| `npm run check` | 以上五项 |

KaTeX 统一配置在 `src/lib/katex-options.ts`：`{ trust: false, throwOnError: false, strict: "ignore", maxSize: 50, maxExpand: 1000, output: "htmlAndMathml" }`。

## 规则第 15 条第 8、9 款与采纳通知（摘要）

- 课程状态只允许 draft→active、active→archived、archived→active；归档后只放行单独 `{ status: "active" }`，改名称等须先恢复。
- 关闭/重开走 `PATCH /questions/:id` 的 `status`。隐藏期间作者/本课老师改 status 为 `409 INVALID_STATE`，其他人 `404`；须先取消隐藏。回答、追问、点赞、采纳不受此限制。
- 采纳通知：`answer_accepted` / `acceptance_changed` / `acceptance_revoked` 由 Mock 按最终结果写入（不通知操作者，改采与取消、幂等、隐藏已采纳回答会被动取消）。列表读取时现算标题，`excerpt` 为 `null`；不可点击时不跳转、不展示原标题。

## 通知补齐与搜索（2026-11-19 batch02）

- Mock `DELETE /answers/:id`：作者未采纳可软删；已采纳作者 `403 ANSWER_LOCKED`；本课老师软删，已采纳则先取消并补发 `acceptance_revoked`。详情页作者有「删除回答」，教师菜单有「删除」。
- `new_comment` 按 api.md 接收人写入（回答作者 / 未软删回答作者 + 提问者），去重、不通知自己。
- 通知读取打码（list 与 markRead 一致）：退出为「该内容已不可访问」，被移出为「你已被移出课程」；隐藏/软删按当前可见性。学生侧匿名作者打码为「匿名同学」，JSON 不含 id/姓名。
- `GET /search`：只搜已加入或任教课程的问题标题和正文；空关键词 `400 INVALID_STATE`；隐藏/软删过滤；`snippet` 纯文本；分页。首页搜索不再传未文档化的 `type` 参数，搜索时不使用 latest/hot/unsolved 排序。
- 采纳隐藏/软删回答：可见且有权 `409 INVALID_STATE`，不可见优先 `404`（与现行 api.md 第 18 项一致）。

## 规则第 15 条第 10 款（2026-11-19 batch03）

- 只改 `status` 不更新 `editedAt`。
- 非隐藏问题：非作者老师混提交标题或正文与 `status` 为 `403 FORBIDDEN`，整单拒绝。
- 隐藏问题含 `status` 的请求（含混提交）按第 15.9 条：作者与本课老师 `409 INVALID_STATE`，其他人 `404`；须先于内容权限判断，避免老师混提交被误判为 403。

## 真实模式与 Mock 提示（2026-11-19 batch04）

- `NEXT_PUBLIC_USE_MOCK !== "false"` 时走 Mock：登录页提供演示账号与演示密码，页脚显示「当前使用 Mock 数据」。
- 真实模式（`NEXT_PUBLIC_USE_MOCK=false`）不渲染演示入口或演示密码说明；`loginAs` 会被拒绝且不改当前会话；启动恢复不会把残留的 mock `sessionStorage` / `localStorage` 当成已登录。
- 页脚版本号取自 `package.json`（`src/lib/runtime-config.ts`），不再手写。

