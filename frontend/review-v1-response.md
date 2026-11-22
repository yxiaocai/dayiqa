# 前端首轮验收意见回应（review v1）

- 日期：2026-11-11
- 对应验收：`/workspace/dayi-qa/reviews/frontend-review-v1.md`（阻塞 0，建议 11）
- 设计文档已更新为 v0.5：`README.md`、`01-tech-stack.md`、`02-pages-routes-ia.md`、`03-wireframes.md`
- 对照：规则 v0.3.3、api.md v0.3.2
- 未改 `/workspace/qa-site-frontend` 代码（另有任务修改）

部分建议（外链图片、登录文案、班级筛选、草稿、「恢复成员」、采纳后编辑）在上一轮文档 v0.3 已按产品决定写入；本轮对照 v0.3.2 与验收清单再次核验，并补齐接口路径、验收宽度、管理员导航与强制改密刷新行为。

| # | 建议摘要 | 处理结果 | 说明 |
| --- | --- | --- | --- |
| 1 | Markdown 不得渲染外部图片，只允许 `attachment://`；实现须净化 | **文档已改** + **代码待改** | 01 §5/§8、03 详情/提问说明已对齐规则 11、v0.3.2 第 9 条与 v0.3.3 第 2 条：渲染时只显示本站附件，外链图片降级为链接或占位，文字外链仍可新开。**保存**时整单拒绝（`400 EXTERNAL_IMAGE_NOT_ALLOWED`），不得静默剥图后保存。验收亦指出此项是实现门禁：骨架 `MarkdownViewer` 须接 sanitize，禁止把 `https://` 当 `<img>`。 |
| 2 | 登录页固定文案「忘记密码请联系管理员重置」，无自助表单；临时密码强制改密 | **文档已改** + **代码待改** | 已对齐规则 2、v0.3.2 第 2、10 条。02 路由、03 §5.1 登录线框均有该句，无找回表单。改密与老师首次登录共用 `/account/password`。实现须加上文案，且走 `POST /admin/users/:id/reset-password`。 |
| 3 | 班级筛选：「全部 / 各班 / 未分班」，某班不含未分班；置顶同一口径 | **文档已改** + **代码待改** | 已对齐规则 3、v0.3.2 第 11 条与 api.md v0.3.2 §6.0：不传或 `all`=全部（含未分班），`none` 或 `unassigned`=未分班，具体 id=该班且不含未分班。前端筛选项仍是全部/未分班/某班，UI「全部」请求时不传参数，「未分班」传 `none`。适用于列表、搜索、教师队列、后台队列，置顶同一口径。 |
| 4 | 提问/回答本地草稿（隔数秒 + visibilitychange），提交后清除；无服务端草稿 | **文档已改** + **代码待改** | 已对齐 v0.3.2 第 7 条、v0.3.3 第 4 条与 api.md v0.3.2 第 17 节。01 §5.2、03 提问/回答线框有「已检测到未提交的草稿」提示条。明确**追问不做本地草稿**，MVP 无服务端草稿接口（不要调用 `POST /drafts`）。草稿按当前登录用户 ID 隔离；登出时清除该用户本机草稿；关标签或刷新但不登出仍可恢复；提交成功后清除。不得存令牌。 |
| 5 | 成员管理统一为「恢复成员」，一点即恢复，不用邀请码、不并列「重新邀请」 | **文档已改** + **代码待改** | 已对齐规则 3、v0.3.2 第 6 条。文案改为「恢复成员」；路径为 `POST /courses/:id/members/:userId/restore`。主动退出不走此接口（`409 INVALID_STATE`），须用当前有效邀请码加入。 |
| 6 | 删除「管理员同时任教」导航；管理员只进 `/admin`，不展示老师工作台 | **文档已改** + **代码待改** | 已对齐规则 13、v0.3.2 第 4、5 条。02 导航与路由、03 角色说明已删除该分支。管理员登录后默认 `/admin`；不展示问题、提问、加入课程、老师工作台。`GET /teacher/queue` 对管理员一律 403；全站队列/汇总走 `GET /admin/question-queue`、`GET /admin/stats`。 |
| 7 | P0 验收宽度补 360、393、430；768 至少必测回归（含横屏） | **文档已改** + **代码待改** | 01 §3.1/§3.3、02 §7、测试视口已改为手机 360、375、390、393、414、430；笔记本 1280、1440；768（含横屏）为必测回归。主路径无需横向滚动，热区 ≥44px，无仅 hover 操作。 |
| 8 | 邀请码路径与后端对齐：`invite-code/reset`，请求含有效期 | **文档已改** + **代码待改** | 已对齐 api.md v0.3.2：`GET /courses/:id/invite-code`；`POST /courses/:id/invite-code/reset`，体为 `{ expiresInDays }`；加入 `POST /courses/join`，体为 `{ inviteCode }`（不再使用 `join-code` / `joinCode`）。字符集 `ABCDEFGHJKMNPQRSTUVWXYZ23456789`（无 I/L），至少 10 位，展示统一大写，输入大小写均可。 |
| 9 | 管理接口一律 `/api/v1/admin/...`，不要用 `PATCH /users/:id/role`、前台改系统角色 | **文档已改** + **代码待改** | 02 路由表已改为：`GET /admin/users`、`POST /admin/teachers`、`POST /admin/admins`、`POST /admin/users/:id/reset-password`、`GET /admin/courses`、`POST /admin/courses`（必填 `ownerId`，不要调前台 `POST /courses`）、`POST /admin/courses/:id/owner/transfer`、`POST /admin/courses/:id/teachers`、`GET /admin/question-queue`、`GET /admin/stats`、`GET /admin/search`、`GET /admin/questions`、`POST /admin/questions\|answers\|comments/:id/restore`。不能把管理员加为课内老师，处理 `403 ADMIN_CANNOT_BE_COURSE_TEACHER`。不提供把已有账号改派系统角色的入口。 |
| 10 | 采纳后提问者仍可编辑标题与正文，展示「已编辑」；不可删除问题或被采纳回答 | **文档已改** + **代码待改** | 已对齐规则 5、v0.3.2 第 1 条。02 `/q/[id]/edit`、03 详情交互已写明；已有回答时提示「已有回答，请谨慎修改」；不做编辑历史。 |
| 11 | 骨架 `MarkdownViewer` 必须接净化，禁止外部插图；是实现门禁 | **文档已改（列为门禁）** + **代码待改** | 与第 1 条同一实现项。设计不再把外链图列为待确认。不改文档不能关闭本条，必须在实现中完成 sanitize、渲染降级，以及保存时整单拒绝（不得剥图后保存）。 |

无「不采纳」项。

课内角色枚举与「未分班」参数亦已按 api.md 写死为 `owner` | `teacher` | `student` 与 `classId=none`（另承认 `all` / `unassigned` 别名），并从待确认清单移除。强制改密补充（超出原 11 条、按此前任务写入，本轮维持）：改密页提示「请勿刷新，否则需重新登录」；此状态下 `POST /auth/refresh` 返回 `403 PASSWORD_CHANGE_REQUIRED` 时清空会话，回登录页提示「请用临时密码重新登录后完成改密」。

## v0.5 补充（对齐 api.md v0.3.2 与规则 v0.3.3）

原 11 条建议的文档侧结论不变，仍全部为「文档已改 + 代码待改」。本轮仅收口接口与规则增补，不改验收态度：

1. 管理员开课只走 `POST /admin/courses`，必填 `ownerId`；禁止调用前台 `POST /courses`；处理 `ADMIN_CANNOT_BE_COURSE_TEACHER`。
2. `classId`：不传或 `all`=全部；`none` 或 `unassigned`=未分班；具体 id 不含未分班。UI「全部」不传参数。
3. 调班走已有 `PATCH /courses/:id/members/:userId`，请求 `{ classId }` 或 `null`，无新路径。
4. 邀请码字符集、展示大写、输入大小写均可（见上表第 8 条）。
5. 登录页「忘记密码请联系管理员重置」与强制改密 refresh 403 维持。
6. MVP 无服务端草稿；草稿按用户 ID 隔离，登出清除，未登出刷新可恢复，提交成功清除（见上表第 4 条）。
7. 外链图片保存整单拒绝，不得静默剥图后保存；渲染时降级为链接或占位（见上表第 1、11 条）。

