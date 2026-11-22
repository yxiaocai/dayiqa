# 师生答疑网站 MVP（迭代 1）前端设计文档

供产品经理对照 PRD v0.3 验收。界面语言为中文。本目录只放设计文档，不改动现有代码骨架。

## 文档清单

| 文件 | 内容 |
| --- | --- |
| [01-tech-stack.md](./01-tech-stack.md) | 技术选型及理由；响应式与触控（P0）；移动端编辑器；会话（`/api/v1/auth` + Cookie Path=`/api/v1/auth`）、安全、测试、部署；网页版之后的小程序复用（含 v0.3 非 Cookie 刷新模式） |
| [02-pages-routes-ia.md](./02-pages-routes-ia.md) | 页面清单、路由表、信息架构、角色入口可见性、移动端导航与移动端验收清单 |
| [03-wireframes.md](./03-wireframes.md) | 问题列表、问答详情、提问编辑器、老师后台：桌面 + 手机（约 375px）ASCII 线框与说明 |

## 依据材料

- 业务规则：`/workspace/dayi-qa/prd-rules-v0.3.md`（**v0.3.3**，含产品经理决定、待用户复核的增补）。验收意见：`/workspace/dayi-qa/reviews/frontend-review-v1.md`；回应见 [review-v1-response.md](./review-v1-response.md)
- 测试用例：`/workspace/dayi-qa/test-cases-v0.2.md`（对照规则编号撰写；文中仍标注「依赖待确认规则」，但对应条文已在规则 v0.3 确认，本文引用用例编号时按已确认规则理解）
- PRD v0.3 Canvas：已用 ReadCanvas 读到全文（https://cursor.com/canvas/store-895d3aa5-74cc-424e-9904-307d8e00a314/b8a5f674-8f5a-43ac-9342-154be916688a），与规则文件一致
- 后端接口：**以 `/workspace/dayi-qa/backend/docs/api.md`（v0.3.2）为准**。旧稿 `/workspace/qa-site-backend/docs/api.md`（v0.1）作废
- 现有前端骨架：`/workspace/qa-site-frontend`（只读对照，本文不修改该目录）

规则未写明之处不编造，列入各文档末尾「待确认」。

## 变更记录

| 日期 | 说明 |
| --- | --- |
| 2026-11-19 | batch04：真实模式移除演示账号入口与演示密码说明；loginAs 在真实模式拒绝且不改会话；残留 mock 存储不能恢复登录；Mock 提示随模式显示；页脚版本取自 package.json。 |
| 2026-11-19 | batch03：对齐已落盘规则第 15 条第 10 款。隐藏问题含 status 的老师混提交（title/body+status）改为先 409 INVALID_STATE 整单拒绝（batch02 会先因内容权限返回 403）。可见问题老师混提交仍 403。补 title+status 无副作用断言，并把 DEF-009「匿名作者作为操作者」的通知 list/markRead actor 打码纳入 check:notify-search。 |
| 2026-11-19 | 补齐规则 15.6 通知与搜索（前端本地 Mock，非真实联调）：① Mock `DELETE /answers/:id` 及详情页删除入口；已采纳作者 403 ANSWER_LOCKED，老师删除先取消采纳并补 `acceptance_revoked`。② `new_comment` 按文档接收人去重、不通知自己。③ 退课/被移出与隐藏/软删的通知读取打码（list/markRead 一致），学生侧匿名不泄露 id/姓名。④ `GET /search` 与后台 `GET /admin/search` 按 api.md §14：范围、过滤、snippet、分页、空关键词 400。⑤ 采纳隐藏/软删回答可见者 409、不可见者优先 404（api.md 变更记录第 18 项已改，不再是 400）。回归 `npm run check:notify-search`（57/57）。 |
| 2026-11-19 | 补齐 15.8 遗漏的采纳通知，并对齐规则 **v1.0.7 第 15 条第 9 款**：① Mock 按最终结果写入 `answer_accepted` / `acceptance_changed` / `acceptance_revoked`（接收人、不通知操作者、改采/取消、幂等、隐藏已采纳回答被动取消）；写入只存 id，读取现算标题，`excerpt` 恒为 `null`，不可见时打码且 `clickable=false`。通知页、铃铛、个人中心按 `clickable` 决定是否跳转（仅 `/q/:id`，不发明锚点）。② 隐藏期间 PATCH `status`：作者/本课老师 `409 INVALID_STATE`，其他人 `404`；混入正文整单不写入；须先 unhide；不影响 9.5 的回答/追问/点赞/采纳。归档课程仅单独 `{status:"active"}`，其余修改 409（已在 15.8 落地，现与 15.9 一致）。回归见 `npm run check:rule15`（106/106）。 |
| 2026-11-19 | 对齐规则 **v1.0.7 第 15 条第 8 款**：①课程状态只允许 draft→active、active→archived、archived→active；UI 不提供改回 draft 等非法选项（后台状态下拉按 `allowedCourseStatusOptions` 过滤；老师课页用「发布 / 归档 / 取消归档」按钮）。Mock 前台 `PATCH /courses/:id` 与后台 `PATCH /admin/courses/:id` 均按此校验，非法迁移 `409 INVALID_STATE`。归档后只放行单独的 `{ status: "active" }`，与名称/简介一并提交仍 409。②关闭/重开问题走 `PATCH /questions/:id`，请求 `{ status: "closed" | "open" }`；作者或本课老师可只改 status（不写 editedAt）；重开时有被采纳回答落为 `answered`，否则 `open`；同时改正文时仅作者可提交。③`409` 仍按错误码（及调用处场景文案）显示中文，不解析服务端 message。回归见 `npm run check:rule15`。 |
| 2026-11-11 | 对齐规则 **v1.0.7 第 15 条**：①自己写的回答不显示采纳/取消采纳按钮；`ERROR_MESSAGES` 新增 `CANNOT_ACCEPT_OWN_ANSWER`（「不能采纳自己写的回答」），`errorMessage` 按错误码选文案、不解析 `message`；Mock 采纳自己的回答返回 `409 CANNOT_ACCEPT_OWN_ANSWER`。②草稿课程（`course.status === 'draft'`）隐藏/禁用提问、回答、追问入口，并提示「课程未发布，暂不能提问/回答」；Mock 创建提问/回答/追问返回 `409 INVALID_STATE`。③已关闭问题禁用回答编辑器与追问（含回答下的追问），提示「问题已关闭，不能回答或追问」；Mock 同样 `409 INVALID_STATE`；仍可采纳或取消采纳，状态保持 `closed`。④对已软删的问题做 hide/unhide 返回 `404 NOT_FOUND`；回答和追问的 hide/unhide 对软删项保持幂等 `200`。⑤`409 INVALID_STATE` 按场景在调用处给文案（或用通用「当前状态不允许该操作。」），不解析服务端 message。⑥已归档课程只读逻辑保持不变。⑦新增 `npm run check:rule15`，已接入 `npm run check`。 |
| 2026-11-11 | 对齐规则 **v1.0.7 第 13、14 条**与 DEF-001 / DEF-003：①引用式图片（完整式、折叠式、快捷式）无论有无定义、定义成什么（含 `attachment://`），代码外与公式内一律拒绝；没有定义的引用 remark 只解析成普通文本，所以对「去掉 code / inlineCode 范围后的源文本」再扫一遍 `/!\[[^\]]*\](?!\(\s*attachment:\/\/)/`（反斜杠转义的 `\![…]` 不算）；普通链接 `[a](b)`、`[a][ref]`、`!` 后跟普通文字、`![x](attachment://abc)` 不受影响；②编辑器工具栏去掉默认的「图片」命令，插图只生成 `![alt](attachment://id)`（alt 来自文件名，已去掉会破坏语法的字符）；③共用样例补齐引用式 / 公式内 / 链接 / 转义等 21 条（共 126 条），`image-reference-undefined` 与 `text-exclaim-brackets` 改为 `expectReject=true`；④DEF-001：恢复 react-hooks 两条规则为 error，lint 0 error 0 warning；⑤列表接口：设置 `includeDeleted` 时调用 `GET /courses/:courseId/questions`（第 13 条）。 |
| 2026-11-11 | 对齐规则 **v1.0.7 第 8–12 条**：①计数只统计未隐藏且未软删内容（Mock 由 `syncCounts` 推导，前端只展示服务端值；admin `stats.answerCount` 同口径）；②第 9 条：`commentCount` 含回答下追问；已隐藏问题仅作者与本课老师可见可操作，其他学生 404；已软删问题前台写操作一律 404，仅老师 `restore`；老师 `unhide` 只清隐藏、`restore` 只清软删，后台 restore 清两者；③第 10 条：问题/回答/追问列表 `includeDeleted=true`（仅本课老师；非成员 404、学生 403），老师可 `GET /questions/:id` 打开已软删问题，`/teacher/moderation` 与问答详情页展示灰显「已删除」并可恢复；④第 11 条：公式不再豁免，对 math/inlineMath 的值做标签正则、`![…]` 保守扫描、不含 remark-math 的重解析三道检查，KaTeX 解析失败只显示源码纯文本；⑤第 12 条：标签正则 `/<\s*(img|picture|source|svg|image)(?=[\s/>]|$)/i`，并作用于 html 与 text 节点；渲染断言五种标签均不出现。 |
| 2026-11-11 | 对齐规则 **v1.0.6 / v1.0.7**（代码见 `/workspace/qa-site-frontend`，进度见 [PROGRESS-paused-2026-11-10.md](./PROGRESS-paused-2026-11-10.md)）：①外链图片校验 `src/lib/external-images.ts` 改用 unified + remark-parse + remark-gfm + remark-math 的 mdast（精确版本 11.0.5 / 11.0.0 / 4.0.1 / 6.0.0，与后端一致），只豁免 code / inlineCode（公式已于下一条撤销豁免）；拒绝非 `attachment://` 的 image、全部 imageReference、含 `<img` `<picture` `<source` `<svg` 的 html 节点；②共用样例 `/workspace/dayi-qa/shared/markdown-image-cases.json`，仓库 runner `npm run check:markdown`；③KaTeX 统一配置 `src/lib/katex-options.ts`，测试 `npm run check:katex`；④回答/追问 hide、unhide、restore（`POST /answers/:id/…`、`POST /comments/:id/…`）：详情页教师菜单 + `/teacher/moderation` 列表，归档禁用，隐藏已采纳回答先弹「隐藏后将取消采纳」；后端问答模块未实现，目前只走 Mock（`npm run check:moderation`）。 |
| 2026-11-10 | 管理员可在 `/admin/courses` 编辑课程（`PATCH /admin/courses/:id`，字段 `name`/`description`/`term`/`status`）。简介为 Markdown，提交前整单校验外链图片，`400 EXTERNAL_IMAGE_NOT_ALLOWED` 原样展示且不剥图。归档需确认；归档课程在前台只读，展示「课程已归档，只读」。 |
| 2026-11-10 | 对齐 PRD **v1.0.4**：同一标签合并并发 refresh（含启动 restoreSession），跨标签用 Web Locks（否则 BroadcastChannel）串行化。收到 `409 REFRESH_SUPERSEDED` 稍等（300–800ms 抖动）后再刷新一次，不因此清会话或跳登录；若重试仍 401 再按正常登出回登录。改密 `400 VALIDATION_ERROR` 的 `oldPassword`/`newPassword` 展示在对应输入框下，`429 RATE_LIMITED` 展示限流（可用 `Retry-After`），这些 400/429 不触发 refresh 或清会话。登出无论成功/401/网络错误都清本地登录态与该用户草稿。时间字段按 UTC（`…Z`）接收，界面用浏览器本地时区显示。注册遇 `429 RATE_LIMITED` 在注册页友好提示。登出、改密、管理员重置后旧 access 立即 401，只刷新一次，失败则清会话进 `/login`；改密成功用响应中的新 `accessToken` 替换内存令牌。 |
| 2026-11-11 | v0.5：对齐 api.md **v0.3.2** 与规则 **v0.3.3**。管理员开课只走 `POST /admin/courses`（必填 `ownerId`），禁止调前台 `POST /courses`，处理 `ADMIN_CANNOT_BE_COURSE_TEACHER`；`classId` 不传或 `all`=全部（UI「全部」不传参数），`none`/`unassigned`=未分班，具体 id 不含未分班；调班走已有 `PATCH /courses/:id/members/:userId`（`{ classId }` 或 `null`）；邀请码字符集 `ABCDEFGHJKMNPQRSTUVWXYZ23456789`（无 I/L），≥10 位，展示大写、输入大小写均可；登录文案与强制改密 refresh 403 维持。MVP 无服务端草稿。草稿按登录用户 ID 隔离，登出清除该用户本机草稿，关标签/刷新但不登出仍可恢复，提交成功清除（规则 v0.3.3 第 4 条）。外链图片保存时整单拒绝（`400 EXTERNAL_IMAGE_NOT_ALLOWED`），不得静默剥图后保存；渲染时外链图降级为链接或占位（规则 11，v0.3.3 第 2 条）。 |
| 2026-11-10 | 成员列表确认 `GET /courses/:id/members?includeRemoved=true`（字段 `status`、`removalKind`、`deletedAt`，不含主动退出；老师可见邮箱）。恢复成员越权已登录返回 `404 NOT_FOUND`。负责人用邮箱添加共同授课老师（`POST /courses/:id/teachers` `{ email }`），并可用 `DELETE /courses/:id/teachers/:userId` 取消；后台 `POST /admin/courses/:id/teachers` 接受 `{ email }` 或 `{ userId }`。 |
| 2026-11-10 | 初稿 v0.2：按 PRD v0.3、api.md v0.3 写完三份设计文档。 |
| 2026-11-10 | v0.4：对齐规则 v0.3.2 与 api.md v0.3.1，并收口 `reviews/frontend-review-v1.md` 11 条建议。删除「管理员同时任教」导航（管理员只进 `/admin`）；P0 验收宽度补 360、393、430，768 为必测回归；邀请码与后台路径按 v0.3.1 对齐（`invite-code`、`{ inviteCode }`、`{ expiresInDays }`、`classId=none`、课内角色 `owner\|teacher\|student`、`/admin/question-queue`、`/admin/stats`、`reset-password`、`owner/transfer`、内容 `restore` 等）；强制改密页提示「请勿刷新，否则需重新登录」，refresh 返回 `403 PASSWORD_CHANGE_REQUIRED` 时跳回登录并提示用临时密码。详见 [review-v1-response.md](./review-v1-response.md)。 |
| 2026-11-10 | v0.3：规则文件已更新为 v0.3.1。产品经理拍板原待确认项并增补规则，三份文档已同步：不允许外链图片（修订规则 11）；MVP 不做自助找回，登录页提示联系管理员重置，管理员重置后强制改密（规则 1、2）；按某班筛选不含未分班，「全部」含所有，另加「未分班」（规则 3、5）；老师提问不显示匿名选项（规则 10）；被采纳后提问者仍可编辑正文并显示「已编辑」（修订规则 5）；成员管理对已移除学生用「恢复成员」一键操作（规则 3）；提问/回答草稿自动保存到浏览器本地，刷新/返回可恢复，提交成功后清除。线框补充登录提示、强制改密页、筛选、已编辑、恢复成员、草稿提示条。已定项已移出各文档待确认清单。 |

## 已定约束（摘要）

- 技术栈：React + Next.js（App Router）+ TypeScript + Tailwind CSS
- 客户端：只做响应式 Web；笔记本与手机浏览器可用是 **P0 验收**，不交付独立 App；小程序不在本迭代，但网页版之后会做，鉴权已预留 `X-Client-Type: miniprogram` 的请求体刷新模式
- 范围：一所学校，多课程多班级；自建邮箱账号；前台按课程成员隔离
- 课内角色：课程负责人、共同授课老师（不再使用「助教」）
- 老师课程级统计不在 MVP；管理员不能任教，只使用 `/admin`，不展示老师工作台

## Markdown 图片校验与公式配置（规则 v1.0.7 第 1、7、10、11、12 条）

**KaTeX 配置**（`src/lib/katex-options.ts`，`MarkdownViewer` 与 `MarkdownEditor` 预览的 `rehypeKatex` 共用）：

```ts
{ trust: false, throwOnError: false, strict: "ignore", maxSize: 50, maxExpand: 1000, output: "htmlAndMathml" }
```

- `trust: false`：`\includegraphics`、`\href`、`\url`、`\htmlClass`、`\htmlData` 等命令被禁用，只会渲染成红色命令名文本，不产生 `<img>`、`<a href>` 或自定义属性。**规则 v1.0.7 第 11 条撤销了公式的外链图片校验豁免**（见下），`trust:false` 保留为第二道防线。
- 公式解析失败（`throwOnError:false`）：只显示公式源码纯文本。`src/lib/rehype-katex-plain-error.ts` 把 KaTeX 的 `<span class="katex-error" title="ParseError…">` 收敛成只含源码文本、无任何属性的 `<span class="katex-error">`；只有 `math` / `inlineMath` 节点交给 KaTeX，不会回退成 Markdown 渲染。
- 注意：MathML 的 `<annotation encoding="application/x-tex">` 会原样回显 TeX 源码（惰性文本）。`check:katex` 按「去掉 annotation 后无 `https://x`、任何标签属性都不含 `https://x`」断言。
- 测试：`npm run check:katex`；渲染绕过测试在 `npm run check:markdown`。

**共用样例**：`/workspace/dayi-qa/shared/markdown-image-cases.json`，数组元素 `{ id, markdown, expectReject, note }`，语言无关，前后端共用。前端 runner：`npm run check:markdown`（仓库内另有副本 `scripts/fixtures/markdown-image-cases.json` 随 zip 分发，两份不一致时 runner 报错）。可用环境变量 `MARKDOWN_IMAGE_CASES` 指定其他路径。

**判定口径**（`src/lib/external-images.ts`，unified + remark-parse + remark-gfm + remark-math 解析成 mdast）：

- 只豁免代码：`code`（``` / ~~~ 围栏、未闭合围栏、缩进代码块）与 `inlineCode`。
- 代码之外拒绝：① `image` 的 URL 不是小写 `attachment://<id>`；② 全部 `imageReference`；③ `html` 节点与 `text` 节点中命中标签名边界正则 `/<\s*(img|picture|source|svg|image)(?=[\s/>]|$)/i`（`<sourced>` 不算 `<source>`；`<svg/onload=x>`、结尾的 `<img`、`< img src=x>` 被 CommonMark 解析成 text 节点，同样拒绝）。
- **引用式图片（第 14 条）**：完整式 `![a][ref]`、折叠式 `![ref][]`、快捷式 `![ref]`，有无定义都拒绝（含定义成 `attachment://`），代码外与公式内一律如此；无定义的引用靠「去掉代码范围后的源文本」保守扫描命中，反斜杠转义的 `\![…]` 不算。编辑器插图只生成 `![alt](attachment://id)`（工具栏已去掉默认图片命令）。
- **公式不再豁免**：对每个 `math` / `inlineMath` 节点的值：(1) 原始值套上述标签正则；(2) 原始值保守扫描 `/!\[[^\]]*\](?!\(\s*attachment:\/\/)/`（`![…]` 之后不是 `(attachment://` 即拒绝，覆盖行内外链图、`![x][ref]`、`![x]`）；(3) 把值当 Markdown，用**不含 remark-math** 的 remark-parse + remark-gfm 重新解析，套同一套 image / imageReference / 标签规则（其中的代码仍豁免）。例：「花了 $5 买书 ![](http://evil/x.png) 又花了 $10」整单拒绝；`$a<b$`、`$x^2$`、`$[a](b)`、`$![](attachment://abc)$` 不拒绝。
- 提交入口（提问、编辑问题、回答、追问回复、课程描述）整单拦截，不剥图。
- 渲染：不使用 rehype-raw，`rehype-sanitize` 去掉所有 HTML；`<img>`、`<picture>`、`<source>`、`<svg>`、`<image>` 在代码外一律不渲染（`check:markdown` 对五种标签逐一断言）。

## 回答与追问的隐藏、软删与计数（规则 v1.0.7 第 6、8、9、10 条）

- 接口 `POST /answers/:id/hide|unhide|restore`、`POST /comments/:id/hide|unhide|restore`（api.md 第 7.2、8.1 节，**后端未实现，当前仅 Mock**）。入口：问答详情页每条回答/追问上的「教师操作」菜单；`/teacher/moderation` 的「问题」「回答」「追问」分区。归档课程菜单与按钮禁用；隐藏已采纳回答先弹「隐藏后将取消采纳」；学生看不到他人隐藏的内容，老师（及作者本人）看到灰显的「已隐藏」。
- **includeDeleted**（第 10 条，已定）：问题、回答、追问列表接受 `includeDeleted=true`，仅本课老师（非成员 404、本课学生 403）；软删项带 `deletedAt`、正文照常返回；不影响计数。本课老师还可用 `GET /questions/:id` 打开已软删问题。前端：`/teacher/moderation` 与问答详情页（仅老师）发送该参数；软删内容灰显「已删除」，菜单/按钮提供「恢复」；已软删问题前台一切写操作 404，只有老师「恢复」放行，详情页相应禁用。已隐藏问题：只有作者与本课老师能看、能操作，其他学生 404。
- 隐藏与软删是两个独立状态：老师 `restore` 只清软删，`unhide` 只清隐藏；后台 `/admin/*/restore` 一次清除两者。
- **计数**（第 8 条）：问题的 `answerCount`、`commentCount` 只统计未隐藏且未软删的内容（`commentCount` 含其回答下的追问，条件是追问自身与所属回答都可计入），所有查看者数字相同；前端只展示服务端返回值，不自行重算。Mock 由 `syncCounts`（`src/mocks/store.ts`）推导。

## 规则第 15 条第 8 款（2026-11-19）

- **课程状态**：只允许 draft→active、active→archived、archived→active；改回 draft、draft→archived 返回 `409 INVALID_STATE`。同状态（如 active→active）不算迁移。归档后只放行单独的 `{ "status": "active" }`（取消归档）；同时带 name/description/term 或重复提交 `status: "archived"` 仍 409（api.md §5.2 写明规则原文未覆盖「归档后改名称/描述」，此处按 api.md 现状实现，待产品经理确认）。
- **关闭 / 重开问题**：`PATCH /questions/:id`，`{ "status": "closed" }` 关闭，`{ "status": "open" }` 重开。作者或本课老师可操作；只改 status 不写 `editedAt`。重开时有被采纳回答则落为 `answered`，否则 `open`。同一请求既改正文又改 status 时仅作者可提交。已关闭问题仍不可回答/追问，仍可采纳且保持 `closed`。隐藏期间改 status 的权限边界见第 15 条第 9 款。
- **409 文案**：不解析服务端 `message`。非法课程状态迁移用「课程状态只允许：草稿改为进行中、进行中改为已归档、已归档改回进行中。」；其它场景仍用 `invalidStateMessage` 或通用「当前状态不允许该操作。」。
- **归档后改名称/描述**：规则第 15 条第 9 款已确认仍为 `409 INVALID_STATE`，须先单独恢复再改；与既有 Mock/UI 一致。不再视为待确认。

## 规则第 15 条第 9 款与采纳通知（2026-11-19）

- **隐藏期间 PATCH status**（关闭/重开）：作者及本课老师 `409 INVALID_STATE`，其他已登录用户 `404`。须先 `unhide` 再按正常权限关闭或重开。该限制也适用于同时改正文等字段的请求，整单不写入。只针对 `status`，不取消第 9 条第 5 款允许的回答、追问、点赞、采纳；作者仅改正文仍按原权限。详情页对作者/老师提示「请先取消隐藏，再关闭或重新打开问题。」
- **归档课程改课程**：仅负责人或后台管理员可单独提交 `{ status: "active" }` 恢复；混入其他字段或修改 name/description/term 仍 `409`，先恢复再改。
- **采纳通知**（api.md §10、§12，补 15.8 第 4 点）：按最终结果写入。新被采纳作者收 `answer_accepted`；被换掉且与新作者不同的原作者收 `acceptance_changed`；取消或因隐藏被动取消时原作者收 `acceptance_revoked`。不通知操作者自己。重复采纳同一回答、本来没有采纳再取消：200、不发新通知。类型已在前端 `NotificationType` 中；展示用 `NOTIFICATION_LABEL`（回答被采纳 / 采纳已更改 / 采纳已取消），可点击时跳 `/q/:questionId`（文档未规定回答锚点，未发明）。写入只存 id，读取现算标题，`excerpt` 恒为 `null`；不可见时文案为「该内容已不可访问」或「你已被移出课程」，`clickable=false`。

## 规则第 15 条（2026-11-11）

问答模块实现裁定的前端部分（规则文件第 15 条，代码见 `/workspace/qa-site-frontend`）：

- **采纳自己的回答**：详情页对 `answer.authorId === 当前用户` 的回答不渲染采纳/取消采纳按钮。错误码 `409 CANNOT_ACCEPT_OWN_ANSWER`，文案「不能采纳自己写的回答」。老师仍可采纳提问者的自答。
- **草稿课程**：首页「我要提问」、提问页表单、详情页回答/追问入口禁用或隐藏，提示「课程未发布，暂不能提问/回答」。Mock 对草稿课下创建提问、回答、追问返回 `409 INVALID_STATE`。
- **已关闭问题**：回答编辑器与追问（含回答下的追问）禁用，提示「问题已关闭，不能回答或追问」。仍可采纳或取消采纳，问题状态保持 `closed`（Mock 相同）。
- **软删 hide/unhide**：已软删的问题再 hide/unhide 返回 `404 NOT_FOUND`；已软删的回答、追问 hide/unhide 幂等返回 `200`，只改隐藏状态。
- **409 文案**：不解析服务端 `message`。调用处用 `invalidStateMessage({ course, question })` 按场景选文案；未传入场景时用通用「当前状态不允许该操作。」。已归档课程仍提示「课程已归档，只读」。
- 回归：`npm run check:rule15`（已纳入 `npm run check`）。

## 技术债
- ~~DEF-001：`set-state-in-effect` 与 `refs` 降为 warning~~ **已修复（2026-11-11）**：16 处全部重构（effect 内不再同步 setState：筛选结果、班级列表、通知、详情页加载状态改为由 key 推导；`useDraftAutosave` 草稿改为在渲染中按条件读一次、ref 只在 effect 里同步；登录页一次性原因用 `useSyncExternalStore`），两条规则已恢复为 `error`，`npm run lint` 0 error、0 warning。
- 暂无其他登记项。

### 2026-11-11 KaTeX 版本统一
- 发现 rehype-katex 7.0.1 自带 katex 0.16.47，实际渲染用的是它，而样式表是 0.19.1。
- package.json 把 katex 锁成 0.19.1，并加 `"overrides": { "katex": "$katex" }`；现在 `npm ls katex` 全部是 0.19.1 deduped。
- check:katex 新增断言：rehype-katex 实际解析到的 katex 必须是 0.19.1。trust:false 不变。
- DEF-004（课程描述表单按 details[0].reason 选文案）已修，测试已 Verified。
