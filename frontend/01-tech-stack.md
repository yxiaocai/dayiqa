# 01 技术选型建议

- 文档版本：v0.5（对齐规则 v0.3.3、api.md v0.3.2）
- 日期：2026-11-11
- 迭代：MVP（迭代 1）
- 对应：PRD / 规则文件 **v0.3.3**、测试用例 v0.2、后端接口文档 **v0.3.2**、验收意见 `reviews/frontend-review-v1.md`

本文只讨论前端技术选型与约束。业务对错以 `/workspace/dayi-qa/prd-rules-v0.3.md`（**v0.3.3**）为准。v0.3.2 起新增条文为「产品经理决定，待用户复核」，复核前按此实现。引用时同时给出章节号（如规则 11）与变更说明编号（如 v0.3.3 第 2、4 条）。

**接口依据：** 以 `/workspace/dayi-qa/backend/docs/api.md`（**v0.3.2**）为准。认证基址 `/api/v1/auth`。课内角色枚举为 `owner`（课程负责人）| `teacher`（共同授课老师）| `student`。旧稿 `/workspace/qa-site-backend/docs/api.md`（v0.1）作废。冲突处以 PRD 为准。

## 1. 已定结论

| 项 | 结论 | 来源 |
| --- | --- | --- |
| 框架 | React + Next.js（App Router）+ TypeScript | 用户指定，取代最初的 Vue 3 默认方案 |
| 样式 | Tailwind CSS，响应式 Web | 用户指定；PRD：只做响应式 Web，不做原生 App 或小程序（本迭代） |
| 账号 | 自建邮箱注册 / 登录 | 规则 1；SSO 暂不考虑 |
| 范围 | 一所学校，多门课程、多个班级 | PRD 概述 |
| 界面语言 | 中文 | PRD 非功能需求 |
| 手机浏览器可用 | **P0 验收**，不是可选优化 | 用户补充；PRD 可用性「常见笔记本与手机浏览器宽度下应可使用」 |
| 小程序 | 不在 MVP 交付；网页版之后会做 | PRD「暂不考虑」独立小程序；用户补充需在选型中预留复用 |
| 权限 | 前端按角色隐藏入口只改善体验，权限校验以后端为准 | PRD 分工与非功能需求；AUTH-017、SEC-AUTH-003 |

当前仓库已有骨架 `/workspace/qa-site-frontend`（Next.js 16、React 19、Tailwind 4）。本文以该方向落地，并指出它与已确认规则、接口结论之间的差距。骨架仍在并行修改，本文只读对照，不改代码。

## 2. 框架：Next.js App Router + React + TypeScript

**选择：** Next.js（App Router）承载 Web；UI 以客户端组件为主；语言为 TypeScript。

**理由：**

- 与用户指定技术栈一致，避免二次换栈。
- App Router 足以组织 MVP 路由（登录、列表、详情、提问、老师治理、管理后台），后续若拆包也不影响页面信息架构。
- 本产品几乎所有页面需登录且按课程隔离，首屏以客户端拉数为主；不把「服务端渲染公开问题页」当作 MVP 目标。
- TypeScript 便于与后端 `User` / `Question` / 错误码对齐，并可以把类型、校验和业务规则抽成无 UI 的纯 TS 模块，供日后小程序复用（见第 12 节）。

**约束：**

- Node.js 20+。
- 编辑器、KaTeX、鉴权上下文等涉及浏览器 API 的部分标记为 Client Component，避免 SSR 水合问题。
- 不在前端实现权限真相：路由守卫与按钮显隐可做，越权请求必须由服务端拒绝（规则全文、AUTH-017、SEC-IDOR 系列）。

**不选：** Vue 3 / Nuxt（用户已改选）；Remix / 纯 CRA（与已有骨架和指定栈不一致）。

## 3. 样式与响应式（P0）

**选择：** Tailwind CSS（与骨架一致），不引入 Element Plus 或其它重型 UI 库。需要无障碍与键盘行为的弹出层、对话框时，可按需加轻量 Headless 方案（如 React Aria / Headless UI），而不是再选一套视觉体系。

**理由：** 体积可控、断点与间距统一、便于按 360–430 与 768 / 1280 出两套布局；中文教育场景不需要一套完完全全的桌面组件库。

### 3.1 断点策略

设计与验收以「手机 + 笔记本」为主，平板不单独出视觉稿，但须能用。

| 档位 | 宽度（CSS 像素） | 布局原则 |
| --- | --- | --- |
| 手机（默认） | 0–767 | 单栏。视觉稿基准宽度 **375**。顶栏只留品牌、通知、溢出菜单；主导航用底部 Tab。筛选、操作按钮纵向堆叠，主按钮全宽或吸底。 |
| 中档 `md` | ≥768 | 顶栏出现完整导航；问题卡片可恢复侧栏计数；老师后台仍以单栏/双栏切换，避免横向表被裁切。 |
| 笔记本 `lg` | ≥1024 | 内容区最大宽度约 72rem（与骨架 `max-w-6xl` 一致）。列表可保留筛选卡片 + 列表；详情为「点赞列 + 正文」；老师后台可多栏（课程列表 + 表单）。 |

**验收宽度（P0，必须实机或开发者工具对照）：**

- 手机（均须跑通主路径，含测试用例列出的宽度）：**360、375、390、393、414、430**（覆盖 iOS Safari 与常见 Android Chrome）
- 笔记本：1280、1440
- **必测回归（含横屏/小平板）：768**。不单独出视觉稿，但须完整可用

视口变化时不得出现横向溢出、不可点击的被遮挡主按钮、或必须悬停才能出现的关键操作。主路径无需横向滚动才能完成。

### 3.2 触控交互

- 可点击热区不小于 **44×44** CSS 像素（点赞、铃铛、采纳、开关、底栏图标均适用）。
- 所有 P0 能力不得只靠 hover 暴露。老师治理（置顶 / 隐藏 / 软删 / 官方回答）在手机上用「更多」菜单或按钮组，点击展开。
- 上传图片不得只依赖拖拽或 Ctrl+V：手机必须能从相册或文件选择器选择（规则 11，QST-002、SEC-UPLOAD-001）。
- 表单控件字号不小于 16px，避免 iOS 聚焦时页面放大。
- 使用 `env(safe-area-inset-*)` 为刘海与底部横条留白；底部导航与吸底按钮不得挡住提交或分页。
- 破坏性或高影响操作（删除、重置邀请码、取消采纳、移出学生）须二次确认，防止误触（规则 3、5、6）。
- 不把滑动手势作为唯一操作路径。

### 3.3 移动端验收清单（P0）

与 `02-pages-routes-ia.md` 第 7 节、`03-wireframes.md` 各页「手机」线框一并验收。对照用例时，同一条业务规则在手机视口下同样成立。

1. 在 **360、375、390、393、414、430** 宽下完成：注册 / 登录、加入课程、浏览列表、搜索、提问（含图片 / 代码 / 公式）、回答与追问、点赞、采纳、查看并跳转通知、老师置顶或隐藏、管理员打开后台。768 宽作为必测回归（含横屏）。失败时有明确中文原因，不暴露内部细节（PRD 可用性；AUTH-015、QST-001–004、ANS-001、CMT-001、LIKE-001、ACCEPT-001、NTF-004、SRCH-001、ADMIN-002）。
2. 未登录访问需登录页时，引导登录，不泄露课程标题或正文（AUTH-015、COURSE-019、SRCH-004、NTF-010）。
3. 空搜索不发起请求，提示输入关键词（规则 8，SRCH-005）。
4. 底部导航或等价入口按角色隐藏：学生看不到「老师工作台」「管理后台」；**管理员只展示「管理后台」与「我的」，不展示老师工作台、提问、加入课程**（规则 13，v0.3.2 第 4、5 条：管理员不能任教，不存在「同时任教」分支；ADMIN-002、ADMIN-003）。
5. Markdown 编辑器在手机上可输入、可预览、可插公式、可从相册上传图片；不依赖拖拽；预览不执行脚本（规则 11，SEC-XSS 系列，QST-002–004）。
6. 公式行内 / 块级在手机详情页可读、可横向滚动，不撑破布局（规则 11，QST-004；渲染美化属 P1）。
7. 通知下拉或通知页在窄屏下完整可用；打码通知不可点击（规则 4、9，NTF-007）。
8. 微信内置浏览器（常见手机打开方式）下登录、Cookie 刷新、上传、外链新开或降级行为可用，并记录限制。
9. 横竖屏切换与键盘弹起时，提交按钮与底栏仍可点，不被键盘长期遮挡。
10. 对照 PERF-001–004：手机网络下列表、详情、通知、搜索可连续使用；分页默认每页 20 条（规则 15）。P0 记录实测，不把建议耗时当作已承诺的 SLA。

## 4. 状态管理与请求层

**选择：**

- 会话与当前用户：内存单例 + React Context（见第 9 节），**不把 access token 写入 `localStorage` / `sessionStorage`**。
- 服务端数据：按资源封装 hooks（课程、问题列表、详情、通知未读数）。建议引入 TanStack Query 做缓存、分页与失效，但不是硬性门槛；若继续自研，须同样支持取消过期请求、401 刷新后重试。
- 请求：统一 `apiFetch`，业务与认证均在基址 `/api/v1` 下（可用 `NEXT_PUBLIC_API_BASE_URL` 配置）。认证接口为 `/api/v1/auth/login`、`/api/v1/auth/refresh`、`/api/v1/auth/logout`、`/api/v1/auth/register`、`/api/v1/auth/change-password`，**不要**再使用独立的 `/api/auth` 前缀。JSON、UTF-8，成功 / 失败形状以 v0.3 为准。
- 课内角色：接口与界面使用「课程负责人」「共同授课老师」，不再使用旧稿中的 `assistant`（助教）作为课内角色。
- 开发期：`NEXT_PUBLIC_USE_MOCK` 切换 Mock 与真实接口，页面不改。

**写操作限流与错误展示：** 规则 15 的限流由服务端执行。前端对 429 展示通用中文提示（如「操作过于频繁，请稍后再试」），对登录冷却展示「尝试次数过多，请稍后再试」（规则 2，AUTH-019、SEC-BRUTE-001）。遇到 `403 PASSWORD_CHANGE_REQUIRED` 时进入强制改密页，不得继续老师业务操作（规则 1，AUTH-021）。校验错误展示 `details` 中的字段信息，其它错误不展示堆栈。未登录为 `401`；已登录但不可见资源为 `404 NOT_FOUND`（避免探测），业务禁则用 `403` / `409`（如第 4 条置顶 `PIN_LIMIT_REACHED`、采纳自己的回答）。

## 5. Markdown 编辑与渲染

按规则 11：支持常用子集——标题、加粗、列表、链接、代码块、图片；允许 http(s) 外链，点击在新标签页打开（QST-028、SEC-XSS-002）。提问必须有标题（5–80 字）；正文与回答各上限 10,000 字；追问 2,000 字；标题合法但正文为空且没有图片、代码块或公式时不可提交；允许「标题 + 图片 / 代码 / 公式」且正文字数为零。前端做即时提示，硬限制在服务端（规则 11，QST-006、QST-007、QST-020、ANS-004、CMT-004、CMT-005）。

**编辑（桌面）：** 继续采用可在客户端动态加载的 Markdown 编辑器（骨架为 `@uiw/react-md-editor`）。桌面可并排「编写 / 预览」，支持工具栏插入代码块与公式定界符，支持粘贴、拖拽、点击上传图片。

**渲染：** `react-markdown` + `remark-gfm` + `remark-math` + `rehype-katex`。图片只渲染本站已上传附件：将 `attachment://<id>` 用详情下发的 `attachments[].url`（约 1 小时签名地址）替换；过期调用 `GET /api/v1/attachments/:id/url`（api.md v0.3）。只替换数组中出现的 id。**不允许外链图片**（规则 11，v0.3.2 第 9 条，v0.3.3 第 2 条）。**保存**时，一旦正文含外链图片、`data:` 图片或裸 HTML `<img>`，整单拒绝，错误码 `400 EXTERNAL_IMAGE_NOT_ALLOWED`，**不得静默剥图后保存，也不得自行剥离后再提交**。前端可在提交前校验并提示，若仍提交，以后端 400 为准，整单不保存。**渲染**（详情、预览）：`![](https://…)` 等外链图片语法不得当 `<img>` 加载，应降级为可点击的普通链接（新标签打开）或「不支持外链图片」占位。文字外链仍允许，点击新开（规则 11 原「允许外链」、QST-028、SEC-XSS-002）。问题、回答、评论详情都带 `attachments`。列表不渲染正文，减轻载荷。

### 5.1 移动端编辑器方案（P0）

`@uiw/react-md-editor` 的默认分栏预览与密集工具栏不适合 375 宽，MVP 必须做移动适配，而不是「缩小后将就用」。

| 项 | 手机方案 |
| --- | --- |
| 布局 | 单栏。默认「编写」页签，另提供「预览」页签，禁止强制左右分栏。 |
| 工具栏 | 单行可横向滚动，只保留 P0 需要的项：标题、加粗、列表、链接、代码块、行内/块级公式、插图。 |
| 公式 | 提供插入 `$ $` 与 `$$ $$` 的按钮，并给一行示例占位；不要求可视化公式面板（公式渲染优化为 P1，见用例 FORMULA）。 |
| 图片 | 工具栏「插入图片」打开系统相册 / 文件选择；校验类型与大小后再走预签名上传。单张 ≤ 5 MB，单篇最多 9 张，仅 JPG / PNG / WebP / GIF，拒绝 SVG（规则 11，QST-027、SEC-UPLOAD-001–003）。成功后在 Markdown 写入 `attachment://<id>`，预览用临时签名 URL。 |
| 高度 | 编写区使用视口剩余高度，键盘弹起时编辑区缩短，底部「发布 / 提交」保持可见或随键盘上推。 |
| 降级 | 若某内置浏览器对 `contenteditable` 不稳，降级为 `textarea` + 预览页签，功能不能缺。 |

提问页与回答 / 追问复用同一套编辑器配置，追问可用更矮的工具栏（追问上限 2,000 字，且 MVP 不对追问点赞，规则 11、12）。

### 5.2 编辑器草稿（v0.3.2 第 7 条，v0.3.3 第 4 条；api.md v0.3.2 第 17 节）

提问编辑器与回答编辑器须自动保存草稿到**浏览器本地**（`localStorage`）。**追问不做本地草稿。** MVP **无服务端草稿接口**，不要调用或预留 `POST /drafts` 一类接口；草稿只存在浏览器本地。

- 触发：每隔数秒（建议 3–5 秒，仅在内容相对上次有变化时写盘），以及页面进入后台时（`visibilitychange` / `pagehide`）。
- 范围：标题、正文、已选课程/班级、已插入的 `attachment://` 引用。回答草稿按问题 id 隔离。编辑已有问题时同样适用。
- 隔离：按当前登录用户 ID 分键存储，不得展示或串用他人草稿。
- 恢复：关闭标签或刷新、从其它页返回，但**未登出**时，若存在该用户未提交草稿，在编辑器顶部显示提示条「已检测到未提交的草稿」，提供「恢复」与「放弃」。恢复后可继续编辑。
- 清除：提交成功后立即删除该条草稿。用户点「放弃」也删除。**登出时清除本机上该用户的全部草稿**，避免共享设备泄露。换账号不得看到上一账号草稿。
- 安全：不得写入 access / refresh token 或 Cookie。这与第 9 节「令牌禁止进本地存储」不冲突。
- 小程序日后若做编辑器，不能复用 Web localStorage，须换平台存储；纯逻辑（防抖、是否可恢复、按用户隔离与登出清除）可抽到 domain 包。

## 6. KaTeX

**选择：** KaTeX + `remark-math` / `rehype-katex`。

**P0 最低标准：** 常见行内公式与块级公式能正确渲染（规则 11，QST-004、ANS-006）。渲染美化放入迭代 2（P1）。

**安全：** 关闭或严格限制 KaTeX 的 `\html` / trust 扩展，防止公式通道 XSS（SEC-XSS-005）。无法渲染的公式以源码降级显示，不得导致整页空白。

## 7. 代码高亮

**P0：** 代码块按文本展示，等宽、可横向滚动，必须转义，不能闭合页面标签或执行脚本（QST-003、SEC-XSS-003）。

**建议：** 增加 `rehype-highlight` 或 Shiki（`rehype-pretty-code`）做语法着色，语言以常见教学语言为先（如 Python、C、Java、JavaScript、SQL、纯文本）。高亮库只在 Client Component 或构建期使用，避免把巨大主题打进首包而不做拆分。

骨架目前未接入高亮库，属于待补，不是规则变更。

## 8. XSS 净化

规则 11 与非功能需求要求：用户输入（Markdown、代码块、图片、链接、公式）须防 XSS。前端展示层必须净化，且不能代替服务端策略。

**选择：**

- 渲染链路默认不开启 `rehype-raw`（不把任意 HTML 当 React 节点）。
- 增加 `rehype-sanitize`（或等价白名单），只放行 Markdown 子集对应的标签与属性。
- 链接：只允许 `http:` / `https:` / 站内相对路径；`javascript:`、`data:`、`vbscript:` 不可点击执行（SEC-XSS-002）。外链 `target="_blank"` 且 `rel="noopener noreferrer"`。
- 图片：只渲染本站上传并经成员鉴权的附件 URL（`attachment://` + `attachments` 数组）。外链图片不渲染为 `<img>`，降级为普通链接或占位。保存提问 / 回答 / 追问时，含外链图片、`data:` 或裸 HTML `<img>` 则整单拒绝（`400 EXTERNAL_IMAGE_NOT_ALLOWED`），**不得静默剥图后保存**（规则 11，v0.3.3 第 2 条）。此项为**实现门禁**：`MarkdownViewer` 必须接 sanitize，不能只靠文档约定。
- 搜索高亮与通知摘要不得拼接未转义 HTML（SEC-XSS-006）。
- 上传拒绝 SVG，不以扩展名为唯一依据（规则 11，SEC-XSS-004、SEC-UPLOAD-003）。

骨架中的 `MarkdownViewer` 尚未加 sanitize 插件，这是 P0 缺口，见文末与对照结论。

## 9. 会话方案（Web）

以 `/workspace/dayi-qa/backend/docs/api.md` v0.3 第 2 节为准。旧稿把 refresh 放在请求体或 `localStorage`、以及把认证前缀写成 `/api/auth` 的说法均作废。

1. **所有业务接口只认** `Authorization: Bearer <access_token>`，**不读 Cookie**。access token 为 JWT，有效期 15 分钟（`expiresIn: 900`），**只存内存**，禁止 `localStorage` / `sessionStorage`。
2. 登录 / 注册成功（Web 模式）：响应体返回 `accessToken`、`expiresIn`、`user`（含 `mustChangePassword` 等），**不返回 `refreshToken`**。refresh 由 `Set-Cookie` 下发：
   `HttpOnly; Secure; SameSite=Strict; Path=/api/v1/auth; Max-Age=604800`（7 天，规则 2）。
3. 只有 `POST /api/v1/auth/refresh` 与 `POST /api/v1/auth/logout` 使用 `credentials: 'include'`，并同时满足 CSRF 要求：请求头 `X-Requested-With: fetch`，`Origin`（或 Referer 回退）必须落在服务端白名单，否则 `403 CSRF_REJECTED`（SEC-CSRF-001）。**Web 端不要在 JSON 里传 `refreshToken`**（v0.3 建议直接拒绝，防止被诱骗成跨模式）。
4. 页面刷新或冷启动：内存无 access 时先调 `POST /api/v1/auth/refresh` 恢复会话。登录响应已带 `user`。刷新若也带回 `user` 则直接使用；v0.3 第 2.4 节 Web 刷新示例目前只列出 `accessToken` 与 `expiresIn`，前端须兼容「有 `user` 用 `user`，没有再请求 `GET /users/me`」。
5. 业务请求遇到 `401 UNAUTHORIZED`：并发共用同一个 refresh Promise，成功后用新 access **重试原请求一次**；refresh 返回 `401 INVALID_REFRESH_TOKEN` 或 `403 CSRF_REJECTED` 则清空内存并跳转登录。
6. 登出只结束当前端这一条 refresh（规则 2，AUTH-014、AUTH-020）。「登出所有端」为 P1，本迭代不做入口。
7. 修改密码走 `POST /api/v1/auth/change-password`（请求 `{ oldPassword, newPassword }`）。老师首次登录、以及管理员重置后的临时密码登录，均须强制进入 `/account/password`，未改密不能进入任何业务功能（规则 1、2，v0.3.2 第 2、10 条，AUTH-003、AUTH-021）。`mustChangePassword === true` 时，**仅**允许 `POST /auth/change-password`、`POST /auth/logout`、`GET /users/me`；**其它接口含 `POST /auth/refresh` 一律 `403 PASSWORD_CHANGE_REQUIRED`**（api.md v0.3.2；规则 v0.3.3 第 3 条）。因此整页刷新无法靠 refresh 恢复会话：改密页须提示「请勿刷新，否则需重新登录」，并尽量在 access（15 分钟）内完成改密。若 refresh 或业务请求在此状态下返回该 403、且内存中已无可用 access，则清空会话并跳回 `/login`，提示「请用临时密码重新登录后完成改密」。改密成功响应含 `user`、`accessToken`、`expiresIn`（Web 同时更新 Cookie），随后可进入业务页。管理员重置会作废该账号全部会话；当事人须先用临时密码重新登录再改密。
8. Refresh TTL 为 7 天，与规则 2 会话期一致（AUTH-018）。前端到期后走刷新或重新登录。
9. 登录失败文案统一为「账号或密码错误」；触发冷却为「尝试次数过多，请稍后再试」。不区分账号是否存在（规则 2，AUTH-012、AUTH-013、AUTH-019）。
10. 老师账号由管理员在后台开通（`POST /api/v1/admin/teachers`），使用临时密码。
11. **MVP 不做自助找回密码**（规则 2，v0.3.2 第 2、10 条）。登录页只提示「忘记密码请联系管理员重置」，不提供邮箱找回表单。邮件自助找回放入迭代 2。管理员调用 `POST /api/v1/admin/users/:id/reset-password`，临时密码只在该次响应出现一次。

内存中的 access 在整页刷新后丢失是预期行为，依靠 Path 为 `/api/v1/auth` 的 refresh Cookie 恢复。因此 Web 必须 HTTPS，且前端与 API 同站（同一 eTLD+1 或反向代理同源），否则 `SameSite=Strict` Cookie 不会被带上。见第 12 节。

**明确禁止：** 用本地存储保存任何令牌（SEC-SESS-002）。编辑器草稿允许写入 `localStorage`（见 5.2），不得与令牌共用键。骨架 README 仍写用 localStorage 存会话、请求层曾把认证基址派生为 `/api/auth`，实现须改到本节与 v0.3。

小程序使用**非 Cookie 刷新模式**，见第 13.2 节，不在本迭代实现，但 Web 客户端不得破坏「模式隔离」（未带 `X-Client-Type` 或值为 `web` 时一律走 Cookie 模式）。

## 10. 上传

按 api.md v0.3（规则 11），旧稿中的 PDF 白名单与单文件 10 MB 已作废：

1. `POST /api/v1/uploads/presign` → `{ attachmentId, uploadUrl, method: 'PUT', headers, expiresAt }`
2. 客户端对 `uploadUrl` 发 `PUT`（带返回的 headers），不经过应用服务器，也不依赖 Cookie
3. `POST /api/v1/uploads/:id/complete`
4. Markdown 只存 `attachment://<id>`，不存长期可猜的公开地址
5. **问题、回答、评论的详情均带** `attachments: [{ id, filename, contentType, size, url, urlExpiresAt }]`。`url` 为约 1 小时有效的签名 GET 地址；过期用 `GET /api/v1/attachments/:id/url`（仍带 Bearer）刷新
6. 渲染时只用附件数组里出现的 id 去替换 `attachment://`，禁止把任意 URL 当图片源
7. 附件访问须校验课程成员身份（规则 11，SEC-IDOR-005）

类型与大小：JPG / PNG / WebP / GIF（MIME 与文件头双重检测），禁止 SVG 及其它类型，单张 ≤ 5 MB，**同一问题、回答或评论**最多 9 张。前端即时提示，服务端硬限制。

## 11. 测试

| 层级 | 范围 |
| --- | --- |
| 单元 | 校验（标题 5–80、密码 8–64 且含字母数字、昵称 2–20、图片类型与张数）、通知打码展示逻辑、`attachment://` 替换、会话刷新与 401 重试、Markdown 危险协议过滤 |
| 组件 | 角色入口显隐、编辑器移动布局、采纳 / 官方按钮的前端显隐（不替代后端） |
| 端到端 | Playwright（或同等）。优先跑测试用例中的 P0-最高：跨课程越权、学生越权删改、XSS、采纳权与唯一采纳；再跑注册登录、加入课程、问答追问、通知、搜索。视口至少覆盖 360、375、393、430 与 1280，并以 768 做必测回归。 |

用例编号以 `test-cases-v0.2.md` 为准。限流与性能（规则 15，PERF、SEC-BRUTE）记录实测，不把建议数字当成已达标承诺。

## 12. 部署

PRD 将「学校自行托管还是统一云端」列为暂不考虑，本文**不做部署产品选型**，只给出前端落地约束：

- 前端与 API 必须能在 HTTPS 下工作，以便 Secure + SameSite Cookie 生效。
- 业务 API 与认证接口同在 `/api/v1` 下；refresh Cookie 的 `Path=/api/v1/auth`。前端与 API 须同站或反向代理成同源（v0.3：禁止 `Access-Control-Allow-Origin: *` 再配 credentials）。不得为了图省事改回 localStorage。
- 预签名上传在浏览器直传对象存储，前端构建不包含密钥。
- 构建产物可用 `next start` 或容器镜像交付；环境变量区分 Mock、API 基址。
- 具体托管方、CI 与域名由后续运维决定。

## 13. 小程序复用（网页版之后，不在本迭代交付）

PRD 本阶段不交付微信小程序。用户已明确：网页版之后会做小程序。本节只约束**现在如何分层，以免把 Web 细节写死**，并不把小程序列入 MVP 验收。当前实现选型保持 **React + Next.js**。

### 13.1 可以复用（建议尽早抽成纯 TypeScript 包）

- **类型定义：** `User`、`Course`、`ClassGroup`、`Question`、`Answer`、`Comment`、`Notification`、错误码、分页 `meta` 等。
- **API 描述与请求层：** 路径、方法、查询参数、请求体、统一解包。把「如何发 HTTP」做成适配器接口（`fetch` / 小程序 `wx.request`），而不是写死 `window.fetch` 与 Cookie。
- **校验：** 规则 1、2、11 中可在客户端提示的长度、密码复杂度、邮箱格式、图片白名单与张数。
- **业务规则函数（无 UI）：** 例如是否显示采纳按钮（提问者或本课程负责人 / 共同授课老师，且不能采纳自己写的回答，规则 6）、置顶是否已满 3 条（规则 5）、搜索空关键词短路（规则 8）、通知是否应展示为不可点击占位（规则 4、9）、角色入口显隐矩阵。
- **状态机 / hooks 中的纯逻辑：** 401 刷新一次再重试、分页参数、上传 presign → PUT → complete 的步骤编排（传输层可替换）。

这些应放在不依赖 React DOM、不依赖 Next.js 的包中，Web 与未来小程序共同依赖。

### 13.2 不能复用（不要指望直接搬）

- DOM 组件与 Tailwind 样式、`@uiw/react-md-editor`、`react-markdown` 的浏览器渲染树。
- Next.js App Router、布局、中间件、RSC。
- **Web 的 Cookie 会话。** 小程序没有浏览器 Cookie，也没有 `SameSite` / `HttpOnly`，不能把 `Path=/api/v1/auth` 的 refresh Cookie 硬套过去。
- 依赖剪贴板、拖拽、`window.open`、任意文件路径的浏览器 API。
- Web 的 CSRF 模型（`credentials` + `X-Requested-With` + Origin 白名单）。

**后端已在 api.md v0.3 第 2.3 节规定小程序非 Cookie 刷新模式（网页版之后实现，不阻塞 Web MVP）：**

- 登录 / 注册带请求头 `X-Client-Type: miniprogram`。服务端**不**设置 refresh Cookie，响应体同时返回 `accessToken`、`refreshToken`、`expiresIn`、`user`。
- refresh 放入微信小程序加密存储 / 用户隔离存储，不得写入可被其它小程序或页面脚本读取的位置。
- 刷新：`POST /api/v1/auth/refresh`，JSON `{ "refreshToken" }`，并继续带 `X-Client-Type: miniprogram`。服务端只从请求体取值，不读 Cookie，不要求 `X-Requested-With`。
- 登出：请求体带 `refreshToken`，只吊销该条。
- **禁止跨模式使用**：Web 会话不接受请求体 refresh，小程序会话不接受 Cookie refresh，否则 `INVALID_REFRESH_TOKEN`。
- 业务接口与上传、附件签名 URL 两套客户端完全相同，仍只认 Bearer。对象存储或 CDN 域名须加入小程序 downloadFile 合法域名（小程序侧配置）。
- `POST /api/v1/auth/wechat` 预留，MVP 返回 `501`，前端不实现入口。
- 禁止为了小程序把 Web 改回 localStorage。请求层应把「凭证携带」做成 `TokenAdapter`（Web Cookie 适配器 / 日后小程序请求体适配器），见 13.3。

### 13.3 建议的代码分层 / monorepo

建议在 Web 实现中后期（不晚于小程序立项前）调整为：

```
packages/
  domain/        # 类型、校验、规则函数（纯 TS，零 UI）
  api-client/    # 端点、解包、TokenAdapter 接口与 401 重试
apps/
  web/           # 现有 Next.js 应用（组件、路由、Cookie 适配器）
  miniapp/       # 日后新增，实现小程序适配器与页面
```

MVP 不必一上来拆仓，但新增代码应避免把规则判断写死在 JSX 里，以便按上述边界剪切。

### 13.4 可选方案比较（仅面向未来小程序，不改变当前 Web 选型）

| 方案 | 与当前 React + Next.js 的关系 | 优点 | 缺点 | 建议 |
| --- | --- | --- | --- | --- |
| 微信原生小程序 | 页面与组件全部重写；可复用 `packages/domain` 与请求编排 | 性能与微信能力最稳，审核路径清晰 | UI 与构建链完全独立，人员要熟悉原生 | 若小程序交互很重、且团队能投入双端 UI，可作为最终形态 |
| Taro（React） | 不能复用 Next 路由与 Web 组件，但 **hooks / 纯逻辑 / 类型** 复用率较高 | 与现有 React 心智一致，适合从本技术栈延伸 | 仍需按小程序组件重写界面；有版本与能力差异 | **较推荐作为小程序起步方案**，前提是逻辑已抽包 |
| uni-app | 以 Vue 为主，和本仓库 React 栈重叠更少 | 多端宣传完整 | 将引入第二套框架，复用反而变差 | **不推荐**作为本项目小程序方案，除非团队整体改栈 |

结论：现在把 Web 做好并抽纯 TS 核心；小程序立项时优先评估 Taro（React）或原生 + 共享包，而不是用 uni-app 重起，更不是把 Next.js 本身编译成小程序。

## 14. 待确认

规则 v0.3.3 与 api.md v0.3.2 已收口原先待确认项。本节不再保留未决项。

实现注意（已定，不是待确认）：Web 的 `POST /auth/refresh` 成功时返回 `accessToken`、`expiresIn`、`user`（api.md v0.3.2 §2.2）。前端仍兼容：有 `user` 则用，没有再请求 `GET /users/me`。强制改密期间 **不要** 调用 refresh 来「续命」（会 403）。

已闭合：课内角色 JSON 为 `owner` | `teacher` | `student`；班级筛选：不传或 `all`=全部（含未分班），UI「全部」请求时不传参数；`none` 或 `unassigned`=未分班，UI「未分班」传 `none`；具体 id 不含未分班。调班走已有 `PATCH /courses/:id/members/:userId`（`{ classId }` 或 `null`），无新路径。管理员开课只走 `POST /admin/courses`（必填 `ownerId`），禁止调前台 `POST /courses`，处理 `ADMIN_CANNOT_BE_COURSE_TEACHER`。邀请码字符集 `ABCDEFGHJKMNPQRSTUVWXYZ23456789`（无 I/L），≥10 位，展示大写，输入大小写均可。MVP 无服务端草稿接口；草稿按登录用户 ID 隔离，登出清除该用户本机草稿，关标签/刷新但不登出仍可恢复，提交成功清除（v0.3.3 第 4 条）。外链图片保存整单拒绝（`EXTERNAL_IMAGE_NOT_ALLOWED`），不得剥图后保存，渲染时降级为链接或占位（规则 11，v0.3.3 第 2 条）。登录文案与强制改密（含 refresh 403）维持。恢复成员、管理接口 `/admin/*`、老师不可匿名、采纳后仍可编辑、管理员不能任教且只走 `/admin`、老师统计不进 MVP，此前已闭合。

