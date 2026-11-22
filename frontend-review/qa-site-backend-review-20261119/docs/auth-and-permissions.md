# 鉴权与权限（v1.0.7）

判定依据：PRD v1.0.7（定稿，已确认）及验收意见。接口细节见 `docs/api.md`。本文给出角色矩阵、会话（含多端与 CSRF）、以及安全与隐私必须落地的点。

---

## 1. 角色模型

两层角色，不可混用。

| 层 | 取值 | 含义 |
| --- | --- | --- |
| 全局 `users.role` | `student` / `teacher` / `admin` | 学生自助注册且不可改角色。老师只能由管理员在**后台**开通（临时密码，首次强制改密）。首个管理员部署时初始化，后续管理员只能由已有管理员在后台添加。 |
| 课内 | 负责人（`courses.owner_id`）+ 成员角色 `teacher` / `student` | 创建课程者成为负责人，并作为 `teacher` 写入 `course_members`。共同授课老师同样是 `teacher` 成员，但不是 `owner_id`。 |

原则：

- 访问某课前台内容，必须是该课**在籍**成员或在任老师。全局 `teacher` 只表示可以开课，不能查看未任教课程。
- **一个账号只有一个全局角色。** 管理员不能被加为课程负责人或共同授课老师（前台或后台的创建、转让 `…/owner/transfer`、添加共同授课 `…/teachers`，若目标为管理员，一律 `403 ADMIN_CANNOT_BE_COURSE_TEACHER`）。**管理员不能在前台**浏览或操作课程内容（规则 13）；全站能力只在 `/api/v1/admin`。
- 共同授课老师：日常教学（提问、回答、官方标识、代为采纳、置顶/隐藏/软删与恢复、管理学生与邀请码、调班、恢复被移除学生）与负责人相同；**不能**添加或移除共同授课老师、不能删除或归档课程、不能转让负责权。禁止自助加入为共同授课老师。老师不能用邀请码以学生身份加入他人课程。
- 课程不能处于零老师状态；负责人退出或被取消前必须先转让。
- 被取消任教或主动退出任教后，前台权限立即失效；历史回答保留；官方标识不自动取消。

---

## 2. 权限矩阵

图例：✓ 允许；— 不允许。管理员列指全局管理员在**前台**的权限（管理员不能任教，故前台始终按非本课成员）；后台另列。

### 2.1 账号与课程

| 操作 | 未登录 | 学生（本课） | 共同授课老师 | 课程负责人 | 老师（非本课） | 管理员前台 | 管理后台 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 注册（仅能成为学生） | ✓ | — | — | — | — | — | — |
| 登录 / 刷新 / 登出当前端 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| 改自己资料 / 改密 | — | ✓ | ✓ | ✓ | ✓ | ✓ | — |
| 开通老师、添加管理员、重置密码 | — | — | — | — | — | — | ✓ |
| 创建课程 | — | — | — | — | ✓ 前台 `POST /courses`（成为该课负责人） | ✗ `403 FORBIDDEN`，不能成为负责人 | ✓ `POST /admin/courses`，**必须**指定一位老师为 `ownerId` |
| 查看自己加入或任教的课 | — | ✓ | ✓ | ✓ | 仅自己的课 | — | 全站 |
| 查看/重置本课邀请码 | — | — | ✓ | ✓ | — | — | 如有需要仅后台 |
| 归档 / 删除课程、转让负责人、增减共同授课老师 | — | — | — | ✓ | — | — | ✓ |
| 凭邀请码加入（学生） | — | 按规则 3；被移除则 `403 MEMBER_REMOVED` | — | — | 拒绝（不能以学生身份加入） | 不能靠加入获得任教，亦不能成为课内老师 | — |
| 恢复被移除学生、移除学生、调班 | — | —（可自行退出） | ✓（恢复：`POST …/members/:userId/restore`；调班：`PATCH …/members/:userId`） | ✓ | — | — | 仅后台 |
| 管理班级 CRUD | — | 仅 GET 列表 | ✓ | ✓ | — | — | ✓ |
| 查看成员列表 | — | ✓ | ✓ | ✓ | — | — | ✓ |

邀请码字符集为 `ABCDEFGHJKMNPQRSTUVWXYZ23456789`，至少 10 位，存储大写，比对不区分大小写。只有 `active` 课程可凭码加入；无效码（不存在、已作废、已过期、课程为草稿 / 归档 / 已删）一律 `400 INVITE_CODE_INVALID`「邀请码无效或已过期」，不区分原因，计入失败限流（账号、IP 分别，15 分钟 5 次，第 6 次起 `429 RATE_LIMITED`）；被移除学生不能凭邀请码自行加入（`403 MEMBER_REMOVED`），须由老师「恢复成员」；主动退出可用当前有效码再加入。见 api.md 第 5.3、5.5 节。

创建课程口径（阻塞项收口）：前台 `POST /courses` **只允许**全局角色 `teacher`；学生与管理员一律 `403 FORBIDDEN`，管理员调用不会成为课程负责人。管理员只能使用后台 `POST /admin/courses`，请求必须带 `ownerId`，且 `ownerId` 必须是已开通的全局 `teacher`（不能是管理员或学生），否则 `403 ADMIN_CANNOT_BE_COURSE_TEACHER`。

编辑课程（`name`、`description`、`term`、`status`）：前台仅负责人，路径 `PATCH /courses/:id`；管理员走后台 `PATCH /admin/courses/:id`。共同授课老师不能编辑或归档。未登录调用后台接口：`401 UNAUTHORIZED`。已登录的老师或学生（即使是该课负责人）调用后台接口：`404 NOT_FOUND`，课程数据不变。课程已归档后仅放行单独的 `status: active`（规则第 15 条第 8 款）；其它字段修改仍 `409 INVALID_STATE`，数据不变。名称不合法（不足 2 字、仅空格、超过 60 字）：`400 VALIDATION_ERROR`，数据不变。课程描述适用外链图片禁则，违规 `400 EXTERNAL_IMAGE_NOT_ALLOWED`。归档与名称校验同样适用于前台 `PATCH /courses/:id`。

### 2.2 内容与教学

| 操作 | 学生（本课） | 共同授课 / 负责人 | 非本课（含管理员前台） |
| --- | --- | --- | --- |
| 查看未隐藏、未软删内容 | ✓ | ✓ | — |
| 查看隐藏内容 | 仅自己是作者 | ✓ | —（后台可看） |
| 查看软删内容 | — | 教师管理入口 | —（后台可看并恢复） |
| 提问 / 回答 / 追问 | ✓（课程 active） | ✓ | — |
| 匿名提问 | 仅学生；P1 能力但权限先落地（规则 10） | 拒绝（`403 ANONYMOUS_NOT_ALLOWED`） | — |
| 改自己的提问/回答/追问 | ✓（无固定时限；已采纳后仍可改题干并打 `editedAt`，但不能删该问题；已采纳回答锁定） | 同样受锁定；不能改写学生正文 | — |
| 改写他人正文 | — | —（规则 14） | — |
| 软删自己的提问（无已采纳时）/ 未采纳回答 / 追问 | ✓ | ✓ | — |
| 隐藏 / 软删 / 恢复本课内容、置顶（最多 3） | — | ✓ | — |
| 官方标识 | — | ✓ | — |
| 采纳 / 取消 / 改采 | 仅自己的问题，且不能采自己写的回答 | ✓（不能采自己写的；可采提问者自答） | — |
| 点赞问题和回答（不能给自己点） | ✓ | ✓ | — |
| 默认搜索 | 本课或「我加入的全部课程」；不见他人隐藏与全部软删 | 可搜本课隐藏；软删不进默认搜索 | 前台搜不到未加入的课；全站搜索仅后台 |
| 教师待办 `/teacher/queue` | — | 仅自己任教的课 | 一律 `403 FORBIDDEN`；全站队列走 `/admin/question-queue` |
| 课程级统计 `/teacher/stats` | — | **MVP 不开放**（规则 13，迭代 3） | 全站汇总走 `/admin/stats`，不含正文 |
| 上传与刷新附件 URL | 本课成员 | ✓ | — |

归档课程对所有人只读（PRD v1.0.6 第 3 条、v1.0.7 第 4 条；完整清单见 api.md 第 5.7 节）：

- **仍放行**：学生主动退出、老师移除学生（`DELETE /courses/:id/members/:userId`）；增删共同授课老师（含后台）；转让负责人（含后台）；删除课程（`DELETE /courses/:id` 仅负责人、`DELETE /admin/courses/:id` 仅管理员）。
- **一律 `409 INVALID_STATE`**：改课程（归档后只放行单独的 `status: active` 取消归档；课程状态只允许 draft→active、active→archived、archived→active）、重置邀请码、班级增删改、调班、恢复成员；以及提问、回答、追问、点赞、采纳、置顶、隐藏、软删与恢复内容（含回答 / 追问的 hide / unhide / restore）——问答类随问答模块实现。凭码加入归档课程按无效码处理（`400 INVITE_CODE_INVALID`）。

课程成员列表 `includeRemoved=true`：非本课成员 `404`，本课学生 `403`，负责人与共同授课老师可用。

回答 / 追问的前台隐藏、取消隐藏、恢复（`POST /answers/:id/hide|unhide|restore`、`POST /comments/:id/hide|unhide|restore`，PRD v1.0.7 第 6、8 条，**随问答模块实现**）：仅本课负责人或共同授课老师；未登录 `401`；非本课成员（含未任教的管理员）`404`；本课学生 `403`；成功 `200`；归档 `409 INVALID_STATE`；重复操作幂等 `200`；已采纳回答被隐藏后自动取消采纳，恢复后保持未采纳。

---

## 3. 鉴权流程与多客户端 CSRF

完整请求示例见 `docs/api.md` 第 2 节。这里只固化必须实现的规则。

### 3.1 令牌

| | Access | Refresh |
| --- | --- | --- |
| 形态 | JWT，15 分钟 | 不透明串，7 天，只存哈希 |
| Web | 响应体返回，前端只存内存，请求头 `Authorization: Bearer` | **只**通过 `Set-Cookie`：`HttpOnly; Secure; SameSite=Strict; Path=/api/v1/auth`。响应体**不**返回 refresh |
| 小程序 / App | 同上，存客户端内存或等价短期处 | 登录时请求头 `X-Client-Type: miniprogram`（或 `app`），refresh 在响应体返回，客户端安全存储；刷新放请求体 |
| 业务接口 | **只认 Bearer，不读 Cookie** | 不用于业务接口 |

会话表必须记录 `client_type`。绑定 Cookie 的 web 会话不接受请求体 refresh，反之亦然，否则 `INVALID_REFRESH_TOKEN`。两种模式共用旋转、10 秒宽限与复用检测、改密作废其他会话、登录限流、多端登录、登出只吊销当前这一条。

**refresh 并发宽限与复用（PRD v1.0.4 第 5 条、v1.0.5 第 2、3 条）：** 一条 refresh 被旋转后，自服务端记录的旋转时间起经过时间 **≤ 10.000 秒（含正好 10 秒）**再次提交，视为并发刷新：返回 `409 REFRESH_SUPERSEDED`，不触发复用检测、不吊销任何会话（Web 不清 Cookie）。**> 10 秒**再提交按复用处理：本次返回 `401 INVALID_REFRESH_TOKEN`（与无效 / 过期 / 已吊销同码，不单独暴露「检测到复用」），同时吊销该用户**全部**会话，各端 access 立即 `401`，Web 响应清空 refresh Cookie。宽限只对 `revoked_reason = rotated` 的 token 生效；登出 / 改密 / 重置 / 复用吊销的 token 不给宽限。宽限秒数由服务端配置 `REFRESH_GRACE_SECONDS`（默认 10）。

生产 Web 用前端**同域反代**，Cookie 同源可用。`POST /api/v1/auth/refresh` 与 `/auth/logout` 在 Web 模式下必须：

- `credentials: 'include'`；
- `Origin` 落入白名单（同域也要校验）；
- 请求头 `X-Requested-With: fetch`。

缺一则 `403 CSRF_REJECTED`。这是 Web CSRF 的主要防线（业务接口因不读 Cookie、access 不自动随跨站请求发出，天然不受经典 Cookie CSRF 影响）。小程序刷新不要求该自定义头，但要校验 `X-Client-Type` 与会话一致。

`login` 与 `refresh` 响应体都带 `user`（与 `GET /users/me` 相同）。页面刷新时 Web 先调 `/api/v1/auth/refresh` 恢复会话。

### 3.2 访问业务接口

1. 无/坏 access → `401`。前端刷新重试一次（见 api.md 2.5）。
2. 用户已注销 → `401`。会话已被吊销（登出、改密的其它会话、管理员重置、复用检测）→ access 立即 `401`，不等 15 分钟自然过期（比最初文档更严，PRD v1.0.4 第 8 条已认可）。
3. `must_change_password` 为 true 时，**仅**允许 `POST /auth/change-password`、`POST /auth/logout`、`GET /users/me`；其余接口（**含** `POST /auth/refresh` 与全部业务接口）→ `403 PASSWORD_CHANGE_REQUIRED`。PRD v1.0 已确认维持这一口径（强制改密期间整页刷新不能靠 refresh 续会话，须用仍有效的临时密码重新登录）。
4. **资源级鉴权**：由问题/回答/评论/附件解析到 `course_id`，查在籍 `course_members` 或负责人。非成员 → `404`。不要只信 JWT 里的全局角色；管理员前台不享受课内老师权限（管理员也不能任教）。管理后台走单独的 Admin Guard。
5. 写操作再检查负责人 vs 共同授课、是否作者、课程是否 `active`、采纳锁定等。

### 3.3 改密、重置与限流

用户自己改密（含老师首次强制改密）立即吊销该账号**其他端**全部 refresh，只保留当前这次改密会话。

管理员调用 `POST /admin/users/:id/reset-password`：服务端生成临时密码，只在响应中返回一次，禁止写入日志；`must_change_password = true`；**作废该账号全部会话**。MVP 无自助找回，邮件找回为迭代 2。

登录冷却**按两个维度分别计数**，任一达到连续失败 5 次即对该维度冷却 15 分钟：

- 按规范化后的邮箱（换 IP 不清零）；
- 按 IP。

存在与不存在的账号同一口径；邮箱格式不合法同样按「账号或密码错误」处理并计数。提示：「账号或密码错误」（`401 INVALID_CREDENTIALS`）或冷却时「尝试次数过多，请稍后再试」（`429`）。建议用 Redis 存计数与锁定期。其它限流见 api.md 第 1.4 节（注册：只计失败的注册——含 `EMAIL_TAKEN` 与校验失败——每 IP 每小时 20 次，第 21 次起 `429 RATE_LIMITED`，成功注册不计数；改密原密码失败每用户 15 分钟 5 次；搜索 30/分钟；写操作 20/分钟；加入课程失败 15 分钟 5 次，按账号与 IP 分别）。

**登出：** `POST /auth/logout` 幂等，refresh 无效、已吊销或缺失仍返回 `204`；Web 的 Origin 与 `X-Requested-With` 校验照常，失败 `403 CSRF_REJECTED`。**Web 模式 login / register**：请求若带了不在白名单内的 `Origin`，返回 `403 CSRF_REJECTED`（防登录 CSRF，比最初文档更严，已认可）。

**改密：** 原密码错误 `400 VALIDATION_ERROR`（`oldPassword`），同一用户 15 分钟内失败 5 次后 `429`；新旧密码相同 `400 VALIDATION_ERROR`（`newPassword`）。

**非管理员访问 `/admin/*`：** 未登录 `401`，已登录的老师 / 学生一律 `404 NOT_FOUND`（不用 403）。

---

## 4. 安全与隐私

### 4.1 密码

argon2id，8–64 位且同时含字母和数字，服务端硬校验。哈希不得出现在接口、日志、错误里。

### 4.2 XSS 与 Markdown

存原文，渲染前白名单净化（标题、加粗、列表、链接、代码块、图片等 PRD 允许的子集）。禁止 `script`、事件属性、`javascript:` / `data:` 危险协议、SVG 内脚本、未约束的 iframe。代码块按文本展示，不能闭合标签。搜索 `snippet`、通知摘要作文本转义。KaTeX 只开安全子集。CSP 作第二道防线，不能代替净化。

**图片不得使用外链。** Markdown 中只允许 `attachment://<id>`（协议小写）引用本站已上传、且属于当前用户与同一课程、状态为 `complete` / `ready` 的图片。服务端在**保存时**校验：**代码之外**的外链图片、`data:` URI 图片、引用式图片、裸 HTML `<img>` / `<picture>` / `<source>` / `<svg>` / `<image>`（标签名边界、不分大小写）一律 **拒绝** 整次请求，错误码 `400 EXTERNAL_IMAGE_NOT_ALLOWED`（不静默剥离后保存）。**只豁免不在公式内的代码**（``` / `~~~` 围栏含未闭合围栏、缩进代码块、行内代码）；引用式图片（完整 `![a][ref]` / 折叠 `![ref][]` / 快捷 `![ref]`，不论有无定义、定义指向什么）一律拒绝（v1.0.7 第 14 条）；**公式（`$…$`、`$$…$$`）不豁免**（PRD v1.0.7 第 11 条）：公式内容用不含 remark-math 的 remark-parse + remark-gfm 再解析并走同样检查，另对公式原文跑保守正则 `/!\[[^\]]*\](?!\(\s*attachment:\/\/)/`，细节见 api.md 6.5。判定与前端渲染用同一套解析（unified 11.0.5 + remark-parse 11.0.0 + remark-gfm 4.0.1 + remark-math 6.0.0）；前端 KaTeX 必须 `trust: false`，代码内的 HTML 不得被执行或渲染。`attachment://` 归属校验失败统一 `400 ATTACHMENT_INVALID`，不区分原因，随附件模块上线，此前只校验协议。

**普通文字链接保留**，仅允许 `http:` / `https:`；`javascript:`、`data:` 等危险协议拒绝或剥离。前端渲染文字链接时使用 `target="_blank"` 与 `rel="noopener nofollow"`。

### 4.3 CSRF

见 3.1。不要给业务接口引入「只靠 Cookie 识别用户」的写法，以免破坏该模型。同域反代下仍保留 Origin + 自定义头校验。

### 4.4 上传与附件访问

白名单 JPG/PNG/WebP/GIF，单张 ≤ 5 MB，单篇 ≤ 9 张，禁止 SVG。MIME + 文件头双检。`complete` 时用 `HEAD` 核对大小与类型。桶不公共读；Markdown 只存 `attachment://<id>`；`GET /attachments/:id/url` 与内容里的 `url` 均为按**当前课程成员资格与可见性**签发的 1 小时签名 GET。非成员猜到 key 或过期 URL 也不能读（签名失效或从未签发）。小程序需把存储/CDN 域名配进合法域名，接口不变。

### 4.5 匿名与序列化

仅学生可匿名提问；老师提交 `isAnonymous: true` 返回 `403 ANONYMOUS_NOT_ALLOWED`。学生可达的任何接口不得返回匿名提问的作者 id 或姓名。做法见 api.md 第 4.5 节（`ViewerContext` + 独立 DTO，单测扫 JSON）。本课程老师前台与管理后台可看真名；管理员不在前台拿真名。通知对学生来源为「匿名同学」。不能事后改匿名状态。`author_id` 仍入库供审计。

### 4.6 通知打码

读取时按接收人**当前**权限决定是否输出标题/摘录以及 `clickable`。离开课程、无权看的隐藏/软删，一律通用占位且不可点击。被老师移除另发一条不可点击的「你已被移出课程」；主动退出不发该条，但旧通知同样打码。跳转再鉴权一次。

### 4.7 越权（IDOR）与课程隔离

校验必须覆盖：页面入口、列表、详情、搜索、通知正文与跳转、附件 URL、直接改资源 id 的写操作。测试至少包括：非本课学生/老师、管理员前台、学生改他人内容、老师改写学生正文、老师用邀请码加入他人课、被移除后再用邀请码加入（`MEMBER_REMOVED`）、把管理员加为课内老师（`ADMIN_CANNOT_BE_COURSE_TEACHER`）、匿名字段泄露、Markdown 外链图片（`EXTERNAL_IMAGE_NOT_ALLOWED`）。邀请码失败不得泄露课程是否存在或标题。

### 4.8 日志

禁止记录密码、令牌明文、Authorization、refresh Cookie。邮箱与 IP 脱敏。生产错误响应无堆栈。敏感管理操作写审计日志（谁、何时、对何资源）。

---

## 5. 实现备忘（NestJS）

- 全局 ValidationPipe（whitelist + forbidNonWhitelisted），硬限制集中在此。
- `JwtAuthGuard`（只读 Bearer）+ `CourseMemberGuard` + `@CourseRoles()` / `@OwnerOnly()`；后台用 `@AdminOnly()` 且与前台 Guard 分离。
- 采纳、置顶计数、点赞计数必须在事务中；采纳与置顶对相应行加锁。
- 软删过滤统一封装。通知序列化走与内容相同的可见性函数。
- Origin 白名单与 Cookie 属性来自配置，便于同域反代与本地开发。
