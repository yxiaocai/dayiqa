# 前端 batch04 独立只读验收（自动 / 证据范围）

时间：2026-11-19 05:05–05:10 PT；记录补记 05:12 PT（America/Los_Angeles，UTC-8）  
验收人：本执行器（无浏览器，**不声称独立页面点击通过**）  
独立副本：`/workspace/dayi-qa/frontend-review/qa-site-frontend-retest-batch04-20261119/qa-site-frontend`  
未改冻结 zip/manifest、未改产品源码、未覆盖旧批次副本、未触 13103/13104/15433/5432、未做全量有状态联调、未读取或回传 secrets 值。

## 1. 交付物 hash（实测，整文件）

| 文件 | 字节 | 实测 SHA256 | 与声明 |
| --- | ---: | --- | --- |
| `/workspace/qa-site-frontend-20261119-batch04.zip` | 257023 | `c9400deb11bdbab869516d26a896449db3332e0891f901cba575375ac06cda02` | 匹配 |
| `/workspace/qa-site-frontend-20261119-batch04.manifest.md` | 6906 | `da223591d6297746f5d5c7be96fa2c03bba620a2a2ff2317c0f5b4396358db3f` | 匹配（整文件，无 batch03 那种自指偏差） |
| `/workspace/qa-site-frontend-20261119-batch04.diff.md` | 1301 | `9455574a7dc3b8f71d3eb26364b3e983b00cb600a75d1c62c42756d5936f1039` | 与 `.sha256` 一致 |
| `/workspace/qa-site-frontend-20261119-batch04-ui-acceptance.md` | 4235 | `407a843bf1c336cfe6307432818eb22385a4c727b62b2560b11125cee5032204` | 与 `.sha256` 一致 |
| `batch04-docs/prd-rules-v1.0.md` | 55271 | `195d269a2e996969e675f077f541e1d1e7ce73a238752fc7ee510831dd584fc8` | 与 `.sha256` 及现行规则一致（15.10） |
| `batch04-docs/api.md` | 130776 | `b243231dc4c46366a421575b361df03871a8e5640689d1293716667e07106983` | 与 `.sha256` 及现行 `backend/docs/api.md` 一致 |

zip 内 104 个文件，前缀均为 `qa-site-frontend/`，不含 `node_modules` / `.next` / `.git` / `.env.local`。manifest 所列工程内关键文件 hash 在独立解压副本中全部匹配（含 `package.json` 0.3.3、`runtime-config.ts`、`auth.ts`、`LoginPage.tsx`、`layout.tsx`、`check-auth-mode.ts`、fixtures `86bf9b24…`）。

**文档快照说明：** 相对 batch03-docs，`prd-rules-v1.0.md` 相同；`api.md` 由 batch03 快照 `66f5d9b0…`（130004 字节）变为 `b243231d…`（130776 字节）。manifest 写明本批未改后端文档，该 api.md mtime 为 2026-11-19 03:55 PT（早于本批打包）。记为快照相对 batch03 已更新，不作为本批前端缺陷。

旧包保留未覆盖：batch03 zip `c4e8a95e…`、batch02 `11aa607a…`。

## 2. 独立自动命令（副本内实测，非自报）

`package.json` scripts 的 `check` 为 markdown && katex && moderation && rule15 && notify-search && **check:auth-mode**。在独立副本 `npm ci`（约 05:07 PT，516 packages）后：

| 命令 | 时间（PT） | 退出码 | 摘要 |
| --- | --- | ---: | --- |
| `NEXT_PUBLIC_USE_MOCK=true npm run check` | 05:07:38–05:07:45 | 0 | markdown 127/127；KaTeX 5/5+10/10；moderation 125/125；rule15 110/110；notify-search 59/59；auth-mode 逻辑子进程双模式均 0（构建/URL 检查未设则跳过） |
| `NEXT_PUBLIC_USE_MOCK=false npm run check` | 至 05:07:58 | 0 | 同上 |
| `NEXT_PUBLIC_USE_MOCK=true/false npm run lint` | 至 05:08:07 | 0 / 0 | `npx eslint -f json`：**93 文件，0 error 0 warning** |
| `NEXT_PUBLIC_USE_MOCK=false npm run build` | 05:08:17–05:08:29 | 0 | Next.js 16.4.6，Compiled 4.0s，16/16 静态页 |
| `NEXT_PUBLIC_USE_MOCK=true npm run build` | 05:08:49–05:08:52 | 0 | Compiled 481ms，16/16 |
| `AUTH_MODE_REAL_BUILD=/tmp/batch04-qa/real-next AUTH_MODE_REAL_URL=http://127.0.0.1:13203/login npm run check:auth-mode` | 05:08:47–05:08:49 | 0 | **15 通过 0 失败**（含真实构建 login.html 无演示文案/无 Mock 页脚、网格被 `USE_MOCK=!1` 短路；GET 13203/login 200 且 HTML/RSC 无演示邮箱） |

日志副本：`frontend-review/qa-site-frontend-retest-batch04-20261119/check-true.log` 等。auth-mode 日志 sha256 `5ccb56112117b0f4e1e21a02c00e329fd0968b0a41b956ec8c67068622cdf73f`。

`check:auth-mode` 在真实 worker 中断言：`listDemoAccounts()` 为空；`loginAs` 抛 `403 FORBIDDEN` 且不改当前会话；残留 `qa-site.mock-refresh` 等 sessionStorage/localStorage **不能**经 `restoreSession` 恢复登录。Mock worker 断言演示列表非空、`loginAs` 可切换并可用残留 mock refresh 恢复。这是 **Node 逻辑/构建产物/GET HTML**，不是浏览器点击。

只读 GET：`http://127.0.0.1:13203/login` 正文含「师生答疑网站前端 v0.3.3」，不含「当前使用 Mock 数据 / 当前为 mock 环境 / 演示密码 / student123 / zhang@example.com」。`http://127.0.0.1:13213/login` 含 v0.3.3 与「当前使用 Mock 数据」。Mock 演示按钮与演示密码为客户端渲染，**不会**出现在首包 HTML 中，故 13213 的 HTTP 源码不能代替页面点击。

## 3. 源码独立核实（DEF-011 / 012 / 013 修复方向）

- **DEF-011：** `LoginPage.tsx` 仅当 `USE_MOCK && accounts.length > 0` 才渲染演示网格；`accounts = USE_MOCK ? listDemoAccounts() : []`（约第 17、60 行），不是 CSS 隐藏。`loginAs` 在 `!USE_MOCK` 时抛 `ApiRequestError(403, FORBIDDEN, "真实模式不支持演示账号登录")`，**不**调用 `remember`/`setSession`。`listDemoAccounts()` 真实模式返回 `[]`。`restoreSession` 在真实模式先 `clearAllMockAuthStorage()`（清 sessionStorage 与误写入的 localStorage 中 `qa-site.mock-refresh` / `qa-site.mock-revoked-refresh`），再走真实 refresh。
- **DEF-012 / 013：** `src/lib/runtime-config.ts` 以 `package.json` 的 `version` 为 `APP_VERSION`（现 0.3.3）；`USE_MOCK` 单一来源。`layout.tsx` 页脚为 ``师生答疑网站前端 v${APP_VERSION}${USE_MOCK ? " · 当前使用 Mock 数据" : ""}``。登录页 Mock 提示仅 `USE_MOCK` 分支。

以上为源码 + 自动脚本已核，**不等于** DEF-011–013 已 Verified。

## 4. 预览环境与 CSRF（未削弱）

当前仍在监听（与 `isolated-env-pids.json` 一致，只读确认）：

- 真实前端 `http://127.0.0.1:13203`（next 281468）反代独立后端 `http://127.0.0.1:13304`（PID 280979），专用 PG `127.0.0.1:16433`（PID 280786）
- Mock 前端 `http://127.0.0.1:13213`（next 270568）
- 旧隔离 13103 / 13104 / 15433 与共享 5432 **仍在、本轮未改**

`RUN.md`（04:48 PT）仍写 13203 反代 13104，**已过时**。以 `evidence/isolation-backend-setup.md`、handoff 与当前 PID 为准：唯一允许 Origin 为 `http://127.0.0.1:13203`。

首次浏览器登录 403 诊断原文保留、未覆盖：`/workspace/qa-site-frontend-20261119-batch04-origin-csrf-diagnosis.md` 与 `evidence/origin-csrf-diagnosis.md` 字节相同，sha256 `b072b6b16d78ae9423eaa7bdc5684f4078a13fc683778d934ab0c0a3a017bfc5`。根因是当时 13203 打到仅允许 13103 的旧后端，不是关掉校验的产品修复。

既有 HTTP 边界记录 `evidence/http-boundary.json`：非白名单 Origin 登录 403 `CSRF_REJECTED`；允许 Origin + 缺 `X-Requested-With` 的 refresh 403；带该头 200。脚本首次因加入课程实际 201、断言只接受 200 而 exit 1，随后只改断言说明，安全项首次即通过。无 Origin 的 200 **不能**当作浏览器通过。

本执行器另做**不使用真实口令、不写会话**的探测（dummy 邮箱，未触旧端口）：

- `POST 13304 /auth/login` Origin `http://127.0.0.1:13103` → 403 `CSRF_REJECTED`，无 Set-Cookie
- 同上 Origin `http://evil.example` → 403，无 Set-Cookie
- `POST 13203 反代 /auth/login` Origin `http://127.0.0.1:13103` → 403，无 Set-Cookie
- `POST 13304 /auth/refresh` 允许 Origin、**缺** `X-Requested-With` → 403，无 Set-Cookie

结论：CSRF / Origin 白名单 / `X-Requested-With` **未见削弱**。未授权全量有状态重跑，未用合成账号做 HTTP 登录。

## 5. 截图与报告区分

交证目录 `/workspace/dayi-local-it-20261119-batch04-preview/ui-evidence/` 及 `evidence/browser-final-handoff.md` 为**前端自报 + 其截图**。本执行器只读了 05–11（及必要对照），未点击。

- **05**（1920×1072，sha256 `7811edd9…`）：真实登录页无演示按钮/密码说明，文案非「当前为 mock 环境」，页脚「师生答疑网站前端 v0.3.3」，访客。与只读 GET 一致。
- **06 与 07 字节完全相同**（sha256 `4d36efc1…`）：「预览学生」打开核验题 `预览核验题：哈希表如何处理冲突`。07 文件名含 refresh，但不能作为「刷新前后两帧」的充分证明，只存在一帧画面。前端称刷新身份保留，待我方浏览器另证。
- **08 与 11 字节相同**（`288aa2a9…`）：访客问题列表「共 0 条」，页脚 v0.3.3、无 Mock 提示。
- **09 与 04 字节相同**（`41315d7b…`）：同样是 13203 访客列表（与 08 仅差 2 字节，画面同类）。
- **10**（`bf5ed29c…`）：13213 仍登录 Mock「小张」，演示账号网格、Mock 提示与演示密码说明可见。

handoff 称视口 1920×1072、手输合成学生登录、打开题 `/q/6f7fd69f-8707-4d52-be4b-2741571a8861`、刷新保留、退出为访客、再访 13213 后回 13203 仍为访客，且未覆盖首次 403 证据。其中登录/退出/刷新的**动作序列**不能仅凭上述终态（尤其 06==07）视为已由本执行器证实。

### 我方独立浏览器第一段（05:06 PT 交来，本执行器未点）

副本：`/workspace/dayi-qa/frontend-review/batch04-browser-segment1/`。

| 说明 | 像素 | SHA256 | 与前端交证关系 |
| --- | --- | --- | --- |
| 真实 13203/login 无 demo / Mock 文案，页脚 v0.3.3 | 1920×1072 | `7811edd9…` | **与前端 05 字节相同**，不作为第二份独立像素 |
| 13213 演示登录后为「小李」学生，可见 Mock 种子题列表 | 1920×1072 | `eb7fc76b…` | **新文件**，与前端 03/10（小张）不同 |
| 返回 13203 刷新后仍为访客，未混演示身份 | 1920×1072 | `41315d7b…` | **与前端 04/09 字节相同**，不作为第二份独立像素 |

文字结论可采用：真实登录页无演示入口；Mock 演示按钮可登录学生（本段画面为小李）；回到 13203 为访客。**本段未做真实账号登录/刷新/退出。** 本执行器仍无浏览器，不把该段写成自己点击通过。

## 6. 缺陷状态（不提前 Verified）

- **DEF-011 / 012 / 013：保持 Open。** 源码、双模式自动脚本、真实登录页 GET/构建产物、我方第一段（登录页无入口、Mock 演示可登录、回真实端为访客）支持修复方向，但**真实模式手输合成账号的登录、刷新、退出尚未由我方浏览器完成**，不得整组改为 Verified，待该段证据合并。
- **DEF-014 / 015 / 016：保持 Open。** 本包声明不修。`NotificationBell.tsx`、`BottomNav.tsx`、`MePage.tsx` 与冻结 batch03 副本 **字节相同**（列表「全部已读」仍不 `setUnread`）。

未修缺口仍包括：删通知 / 退课按钮 / 删追问 / 后台搜索 UI。本批不是全量 UI 通过，亦非整体上线。前批 390×844 仍为 Chrome 设备模拟，不是真机验收。

## 7. 供后续浏览器使用的入口（非敏感）

请用 **http**，不要写成 https。不要打开旧冻结 UI `http://127.0.0.1:13103`（仍为 batch03，含旧 Mock 页脚）。

- 真实登录页：`http://127.0.0.1:13203/login`
- 真实首页：`http://127.0.0.1:13203/`
- 预览核验题：`http://127.0.0.1:13203/q/6f7fd69f-8707-4d52-be4b-2741571a8861`
- Mock 登录页：`http://127.0.0.1:13213/login`
- Mock 首页：`http://127.0.0.1:13213/`

建议续测：在 13203 用合成**学生**手输登录 → 打开核验题 → 刷新是否保身份 → 退出是否为访客；并再确认 13213 会话不能带到 13203。

## 8. 合成 QA 凭据（只给路径与字段名，不给值）

路径：`/workspace/dayi-local-it-20261119-batch04-preview/secrets/credentials.env`（mode 600）

文件头注释写明为 batch04 独立预览专用。按 `evidence/isolation-backend-setup.md`，账号在专用库 16433 上经产品 seed + 带允许 Origin 的 API 合成（管理员 seed、老师开通改密、学生注册加入「预览联调课」），**不是用户私人账号**。本执行器只枚举字段名，未回传任何口令、JWT 或邀请码。

登录可用字段：

- `STUDENT_EMAIL` / `STUDENT_PASSWORD`（建议本段登录/刷新/退出优先用学生）
- `TEACHER_EMAIL` / `TEACHER_PASSWORD`
- `ADMIN_EMAIL` / `ADMIN_PASSWORD` / `ADMIN_DISPLAY_NAME`

非登录账号、请勿拿到浏览器里填的字段：`ALLOWED_ORIGIN`、`JWT_ACCESS_SECRET`。

## 9. 结论

batch04 固定包 hash 与 manifest 整文件 hash 均匹配；独立双模式 check/lint/build 与带构建+URL 的 auth-mode 均为退出码 0。源码与自动层显示 DEF-011–013 的修复已落入本包，DEF-014–016 未改。CSRF 未削弱，首次 403 记录保留。UI **尚未全通过**：我方真实登录/刷新/退出待做；不得将 DEF-011–013 提前 Verified。用户接下来只需用上述合成学生账号在 13203 继续浏览器段，无需新的环境决策。


## 10. 2026-11-19 05:12 PT 记录更新（只记账，未再测、未读凭据）

- **双模式自动验收**结论不变：独立副本 check / lint / build 与带构建+URL 的 `check:auth-mode` 均已通过（见第 2 节）。
- **我方独立浏览器第一段已通过**：真实 `http://127.0.0.1:13203/login` 无演示按钮、无演示密码提示、无 Mock 文案，页脚为 v0.3.3；Mock 13213 演示按钮可登录学生；返回并刷新 13203 仍为访客，未混入演示身份（demo 跨端隔离）。不以前端自报截图替代我方点击；第一段范围不含真实账号登录。
- **浏览器第二段未验**：被凭据安全限制阻塞。拒绝从 `credentials.env` 读取或代填；Vault 无登录、无密码管理器。因此**未登录、未刷新、未退出**真实账号。已向 PM 报告，请其在用户所在聊天安排安全登录协助。不得用脚本或 API 绕过浏览器验收，也不得把前端截图当作我方点击通过。
- **DEF-011 / 012 / 013** 暂维持 **Open / Pending验证**，不改为 Verified，**不声称本批 UI 或整包通过**。
- **DEF-014 / 015 / 016** 仍为 Open（本包未修）。
- 任务**等待用户安全登录协助**，本执行器无活动复测。
