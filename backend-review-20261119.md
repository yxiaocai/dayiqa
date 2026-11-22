# 后端正式交付独立验收报告（694 快照）

- **验收对象**：2026-11-19 03:35 PT 交验的后端树，于 **2026-11-19 03:37:31 PT（America/Los_Angeles，当时为 PST）** 取源码快照。这是阶段性验收，只覆盖该快照，不覆盖其后增量。
- **验收人**：答疑站-测试（只读，独立复跑）。未改后端原件、前端、共用样例，未改 `PROGRESS.md` / `defects.md`，未 clone / push，未联络其他 agent，未建 Page。
- **规则优先级**：`/workspace/dayi-qa/prd-rules-v1.0.md`（v1.0.7，mtime 2026-11-19 03:31:39 PT）优于 api.md 与任何 agent 摘要。用例与断言只采用原文或快照内已落盘文档；原文没有的不写成标准。
- **范围**：问答 15.8 / 15.9、通知与搜索读取及权限、NTF-020 / SRCH-015 门禁、DEF-005 文档、以及前端提出的采纳状态码 / `entityId` 歧义。附件归属、教师队列、统计明确排除，不代表整体上线通过。
- **结论先行**：本快照在隔离库上独立复跑，问答/通知/搜索相关正式 e2e 与全量等价 **694/694** 通过，`build` / `tsc` 退出码 0。NTF-020 / SRCH-015 在本快照上可记为通过。这足以作为「本轮真实接口联调」的**快照基线**。活动源码在取快照后已发生变化，且产品经理已通知还将改 api.md §10 并补 HTTP 断言——**不能把后续增量或当前原目录视为已验收**。不得声称整体上线通过。

---

## 1. 快照与证据路径

| 项 | 路径或值 |
| --- | --- |
| 源目录（只读，未在其中执行 build / test） | `/workspace/dayi-qa/backend` |
| 独立副本 | `/workspace/dayi-qa/frontend-review/qa-site-backend-review-20261119/` |
| 快照说明（时间、逐文件 hash） | 同上 `SNAPSHOT.txt` |
| 本轮日志 | 同上 `logs-qa-review/` |
| 本报告 | `/workspace/dayi-qa/backend-review-20261119.md` |
| 后端自报日志（只读对照，不作为本轮通过证据） | `/workspace/dayi-qa/backend/logs/verification-2026-11-19-rule15-9/` |

源码内容哈希（排除 `node_modules` / `.pgdata` / `dist` / `logs` / `coverage`，只对文件内容哈希再汇总；与路径无关）：

- 取快照时源树与副本一致：`c015d1cc70ef27b5a3d6d1446c2b9cf3972ad9828487f4d2cd1fcd07dc43192d`
- 路径参与的树哈希（当时）：`e63722f3e44c8e167aefbf06852018d3bae66d7908e7568b20245c9fbd2c1d39`
- 副本文件清单 115 个，与源清单一致。`node_modules` 仅为指向原目录的符号链接，供运行，不计入源快照。
- 关键文件（源）mtime / sha256 已写入 `SNAPSHOT.txt`。其中 `docs/api.md` mtime **2026-11-19 03:33:19 PT**，`test/qa-state.e2e-spec.ts` **03:32:53 PT**，`questions.service.ts` **03:32** 量级（见 SNAPSHOT）。

取快照之后，原目录已继续改动（本轮不追拷、不验收这些改动）：

- 2026-11-19 03:40 左右复查：树哈希变为 `0612c852d6ad8d62155c5812fb33e4adf6879512121bd12d44aeba490bbc5a3a`；`api.md` mtime 03:39:22 PT，`questions.service.ts` 与 `qa-state.e2e-spec.ts` mtime 03:39:06 PT。
- 2026-11-19 03:44 左右再查内容哈希：`51587939142c84dad71d723a94a672fd2f72b660755292130d3c16a33adb80b7`。
- 复跑期间原目录上曾有他人 `jest --runInBand`（pid 208929，库 `qa_site_test_run_208929_bc8e0ce4`）。本轮只用自己的 `qa_site_test_run_<pid>_<hex>`，未设 `QA_TEST_SHARED_DB`，未操作 `qa_site` / `qa_site_test`。该并发进程结束后其库已不在；结束后库列表仅余 `qa_site`、`qa_site_test`。

所有命令均在副本目录执行，并设置 `SKIP_LOCAL_PG=1`（副本无 `.pgdata`，复用当时已在 `127.0.0.1:5432` 运行的本机 Postgres，数据目录仍为原 `.pgdata`）。显式 unset `QA_TEST_SHARED_DB`、`QA_TEST_KEEP_DB`。

---

## 2. 测试隔离

已阅读快照内 `test/global-setup.ts`、`global-teardown.ts`、`db-isolation.ts`、`env.ts`、`scripts/local-pg.sh`。默认（未设 `QA_TEST_SHARED_DB=1`）每次运行新建 `qa_site_test_run_<pid>_<hex>`，`prisma migrate deploy` 后写入 `QA_TEST_RUN_DATABASE_URL`，`globalTeardown` 删除（名称前缀校验，拒绝删非运行库）。基准库名须含 `test`。`QA_TEST_SHARED_DB=1` 才会清空共用的 `qa_site_test`，本轮未使用。

跑前库：`postgres`、`qa_site`、`qa_site_test`，以及一条他人残留 `qa_site_test_run_208200_b8093568`（属主 pid 已不在；setup 按设计可清理死进程残留）。本轮三个测试命令实际使用并已删除：

| 运行 | 隔离库 | 结束后是否删除 |
| --- | --- | --- |
| 指定三文件 | `qa_site_test_run_208399_08708f6d` | 是 |
| 全量 `npm test` | `qa_site_test_run_210318_5e5cd1c8` | 是 |
| 共用样例补跑 | `qa_site_test_run_212718_73324577` | 是 |

全部命令结束后库列表仅为 `qa_site`、`qa_site_test`，无本轮 `qa_site_test_run_*` 残留。隔离可确认，故未中止。

---

## 3. 独立复跑结果（时间均为 America/Los_Angeles）

工作目录：`/workspace/dayi-qa/frontend-review/qa-site-backend-review-20261119`。环境：`SKIP_LOCAL_PG=1`，未设置 `QA_TEST_SHARED_DB` / `QA_TEST_KEEP_DB`。

### 3.1 指定三文件

命令：`npm test -- --runTestsByPath test/qa-content.e2e-spec.ts test/qa-state.e2e-spec.ts test/qa-notifications-search.e2e-spec.ts`

- 开始：2026-11-19 **03:39:16 PT**
- 结束：2026-11-19 **03:39:51 PT**
- 退出码：**0**
- Jest：`Test Suites: 3 passed, 3 total`；`Tests: 87 passed, 87 total`；用时 31.235 s
- 计数与交验说明一致：`qa-content` 经 `describe.each` 三种内容展开为 **44**；`qa-state`（含 15.9 角色矩阵）**34**；`qa-notifications-search` **9**；合计 87。
- 日志：`logs-qa-review/targeted.log`、`targeted-times.txt`

### 3.2 全量 `npm test`

命令：`npm test`（即 `jest --runInBand`）

- 开始：2026-11-19 **03:40:55 PT**
- 结束：2026-11-19 **03:42:31 PT**
- 退出码：**0**
- Jest：**12 passed + 1 skipped** 套件；**566 passed + 2 skipped**，合计 568；用时 93.364 s
- 日志：`logs-qa-review/full.log`、`full-times.txt`

跳过原因属于**副本相对路径**，不是产品缺陷：`test/markdown-shared-cases.e2e-spec.ts` 默认读取 `join(__dirname, '..', '..', 'shared', 'markdown-image-cases.json')`。在原目录可解析为 `/workspace/dayi-qa/shared/...`；在副本中落到不存在的 `frontend-review/shared/`，文件约定「不存在则整组跳过」。未改共用样例，也未改测试源码。

### 3.3 共用样例补跑（纠正路径后）

命令：`MARKDOWN_CASES_FILE=/workspace/dayi-qa/shared/markdown-image-cases.json npm test -- --runTestsByPath test/markdown-shared-cases.e2e-spec.ts`

- 共用样例仍为 **127** 条、id 唯一（只读计数，未改文件）
- 开始：2026-11-19 **03:43:22 PT**
- 结束：2026-11-19 **03:43:25 PT**
- 退出码：**0**
- Jest：`1 passed` 套件；**128 passed**（1 条结构 + 127 条样例）；用时 0.484 s
- 日志：`logs-qa-review/shared-cases.log`、`shared-times.txt`

因此本快照全量等价为 **566 + 128 = 694** 通过，与后端自报「最终 694/694」的**条数**一致。后端自报不能代替本轮复跑；条数对齐是在纠正副本样例路径并实际跑通之后得到的。

### 3.4 `npm run build`

- 开始：2026-11-19 **03:44:07 PT**
- 结束：2026-11-19 **03:44:10 PT**
- 退出码：**0**（`nest build`，产物写在副本 `dist/`，未写原目录）
- 日志：`logs-qa-review/build.log`、`build-times.txt`

### 3.5 `npx tsc --noEmit -p tsconfig.json`

- 开始：2026-11-19 **03:44:10 PT**
- 结束：2026-11-19 **03:44:13 PT**
- 退出码：**0**，日志为空
- 日志：`logs-qa-review/tsc.log`、`tsc-times.txt`

---

## 4. 对规则 15.8 / 15.9 与实现、测试的核对

规则原文（`prd-rules-v1.0.md` 第 15 条第 8、9 款及文末接口表）已实读。本快照测试与实现对照如下，不以产品经理口头摘要为标准。

### 4.1 课程状态机（15.8）与归档只读（15.9）

- 允许迁移：`draft→active`、`active→archived`、`archived→active`。实现：`isAllowedCourseTransition`（`src/courses/courses.service.ts`）。测试：`test/courses.e2e-spec.ts` 的 `FROM_TO`，前台与后台各跑一遍。
- 改回 draft（`active→draft`、`archived→draft`）以及 `draft→archived`：规则写 409 `INVALID_STATE`。实现与测试均如此断言。
- 归档后仅允许单独 `{ status: "active" }`；混入 `name` / `description` / `term` 或只改这些字段：409。`qa-state` 15.9 与 `courses.e2e-spec`、以及归档后再单独恢复再编辑，均有断言。共同授课前台取消归档 403、负责人走后台 404，也有覆盖。
- **规则交界（记录，不自行改判）**：第 8 款写「同状态请求沿用既有幂等规则：不算迁移、不报错」。第 9 款写归档后仅允许单独 `status: active`。快照 api.md §5.2（约第 613–614 行）已写明：`active→active` 等同状态不报错，但归档课上**重复提交 `status: "archived"` 仍 409**。实现先走归档只读分支，测试将 `archived→archived` 列为不允许。这是 15.8 与 15.9 / 已落盘 api.md 的交界，本报告不另开缺陷，也不把「应 200」写成标准。

### 4.2 关闭 / 重开、隐藏期间 PATCH status（15.8 / 15.9）

- 关闭：`PATCH /questions/:id` `{ status: "closed" }`；重开 `{ status: "open" }`，有已采纳则 `answered`，否则 `open`。只改 status 不写 `editedAt`（规则 + api.md §6.3）。`qa-state` 对内部状态 `open` / `answered` / `closed` 隐藏后再 unhide、再重开，按是否已采纳断言落态。
- 隐藏期间改 status：作者与本课老师 409 `INVALID_STATE`，其他已登录 404，未登录 401，不写入。`qa-state` 用 8 种角色 × `open`/`closed` 共 16 条，并断言 `updatedAt` / `hiddenAt` 不变。带正文的混合 PATCH 整单 409、正文不保存。
- 限制只针对 status：隐藏后作者/老师仍可回答、两类追问、点赞、采纳，仅改正文仍允许。有对应用例。已关闭问题仍可采纳/取消并保持 `closed`（规则第 15 条第 5 款）亦有断言。

### 4.3 通知：取消 / 更改采纳

- 规则第 8 款：产品上算 1 类，码以 api.md 为准，可拆成 2 个；原作者和新作者都必须收到。
- 快照 api.md §10 / §12：更改时原作者 `acceptance_changed`、新作者 `answer_accepted`；取消或因隐藏/软删被动取消为 `acceptance_revoked`；不通知操作者自己。
- `qa-state` 在 closed 问题上改采/取消：用 Prisma 断言类型与接收人、重复操作不补发、closed 保持 closed。隐藏/软删已采纳回答会发 `acceptance_revoked`，恢复后不自动重新采纳。
- **未断言** HTTP 列表里的 `entityId`（见第 6 节）。NTF-021 原文也只要求断言类型与接收人。

### 4.4 通知 / 搜索读取与权限

- `AppModule` 已挂 `NotificationsModule`。控制器路径与 api.md §12 一致：`GET /notifications`、`GET /notifications/unread-count`、`POST /notifications/:id/read`、`POST /notifications/read-all`、`DELETE /notifications/:id`。
- `GET /search`、`GET /admin/search` 已挂（`QuestionsController` 为根控制器上的 `search`，后台在 `admin-qa.controller`）。
- 测试覆盖：不通知自己；追问接收人去重；分页与未读；他人操作 404、未登录 401；读取时按当前权限打码（隐藏/软删/离开后不返回标题或正文，不泄露匿名提问者）；`member_removed` 自始不可点击、无问题标题；搜索空白 400 `INVALID_STATE` 且不耗限流；不登录 401；只搜问题不搜回答；snippet 无 HTML 高亮；通配符按字面；学生侧匿名打码；隐藏/软删过滤；后台含隐藏、软删需 `includeDeleted`；非管理员访问后台搜索 404；`courseId`/`classId`/`tag` 范围；第 31 次 429 `RATE_LIMITED`；无权限课程 404。

### 4.5 NTF-020 / SRCH-015 门禁（本快照）

对照 `test-cases-v2.18.md` 原文：

- **NTF-020**：文档化通知接口必须可用，且 5 类 MVP P0（被回答、被追问、被采纳、取消或更改采纳、被移出课程）可被接收人读取。本快照接口已挂上；5 类均有写入侧落地。HTTP `GET /notifications` 覆盖了列表/已读/删除及 `new_answer`、`member_removed` 的读取打码；`answer_accepted` / `acceptance_changed` / `acceptance_revoked` 与部分 `new_comment` 在 e2e 中主要通过 Prisma 断言类型与接收人，而不是再走一遍 GET。实现读写同一张通知表，不把这一点记为门禁失败，但属于测试路径不完整，列在缺项。
- **SRCH-015**：`GET /search` 必须可用，并满足既有搜索隔离与可见性；交付范围含后台则核 `GET /admin/search`。本快照两条路径均有正式 HTTP 断言，隔离/可见性/限流已跑通。

**本快照上，上述两条门禁可记为通过。** 这不能外推到取快照之后的活动源码。

### 4.6 DEF-005（只读复核本快照文档，并对照实现）

缺陷表在 2026-11-19 03:28 PT 已标 Verified。本轮按原文再核快照内 `docs/api.md`（mtime 03:33:19 PT，128899 字节，hash 见 SNAPSHOT）：

- §6.2 约第 813 行：草稿课程提问写明 `409 INVALID_STATE`（规则第 15 条第 3 款；DEF-005）。
- §7.2 约第 921 行：隐藏/软删已采纳回答后，若当前为 `closed` 则保持 `closed`，不得改回 `open`（规则第 15 条第 5 款；DEF-005）。

实现 `statusAfterAcceptance` 对 `closed` 保持 `closed`；`qa-state` 对关闭后采纳、隐藏/软删已采纳，均断言 status 仍为 `closed`。本快照内文档残留已不在，实现与第 5 款一致。取快照后原 `api.md` 又被改过，那些改动不在本结论内。本轮不改 `defects.md`。

顺带观察（供另一工作流，不在此改表）：03:28 的开放观察项写「错误表 ATTACHMENT_INVALID 未写 complete/ready」。本快照错误表约第 263 行已写附件须为 `complete` / `ready`（并标明随附件模块、当前未实现）。是否关闭该观察项由负责缺陷表的工作流决定。附件归属仍不在本轮验收范围。

---

## 5. 前端提出的契约问题（只认落盘规则 / 文档 / 本快照实现与测试）

以下不采用前端 Mock、也不采用「后端即将改 §10」的口头说明作为标准。口头增量须等最终补交后再验。

### 5.1 采纳已隐藏 / 已软删回答：400 还是 409？

**规则原文**：未写采纳已隐藏或已软删回答的 HTTP 状态码。只写隐藏/软删已采纳回答会自动取消采纳，恢复后保持未采纳。因此不能把 400 或 409 说成「规则已规定」。

**本快照已落盘文档（一致为 400）**：

- 错误表约第 261 行：`400 INVALID_STATE`，「状态不允许，如采纳已软删回答、空关键词搜索」。
- 错误表约第 280 行：一般业务状态错误用 `409 INVALID_STATE`，并写「部分其它状态错误仍用本表中的 `400 INVALID_STATE`（如空关键词搜索）」。
- §10 约第 970 行：「回答已隐藏或已软删：`400 INVALID_STATE`；回答不属于该问题或对调用者不可见：`404`」。

**本快照实现**（`questions.service.ts` `accept`，约第 324–330 行）：

1. 既非提问者也非本课老师：`403 FORBIDDEN`（先于可见性）。
2. 回答不存在或不属于该问题，或 `contentVisible` 为假：`404 NOT_FOUND`（「不可见优先 404」在本快照已经落地，不是尚未实现的新口径）。
3. 对调用者可见但已隐藏或已软删：`400 INVALID_STATE`（与 §10、错误表一致）。
4. 其后才是 `409 CANNOT_ACCEPT_OWN_ANSWER`。

`contentVisible`：老师始终可见；软删对非老师不可见；隐藏仅作者与老师可见。因此：本课老师采他人已隐藏/已软删回答为 **400**；提问者（学生）采他人已隐藏回答因不可见为 **404**；非提问者学生在更早一步已是 403。

**本快照测试**：`qa-state`「不可采纳隐藏/软删回答」对**负责人（老师，可见）**断言 `[400, 'INVALID_STATE']`；对属于其他问题的回答断言 `[404, 'NOT_FOUND']`。没有 HTTP 用例覆盖「提问者对学生已隐藏的他人回答应为 404」。

**与前端 Mock 的关系**：前端 Mock 用 409，与本快照已落盘的 api.md、实现和现有测试（400）不一致。在本快照契约下，联调应按 **400**（老师可见时）和 **404**（不可见时），不能按 Mock 的 409 来验收本快照。产品经理/后端所称「将改为 409 并补 HTTP 断言」属于快照之后的增量，本报告不把它写成现行标准，也不当作已验收。

### 5.2 `acceptance_changed.entityId` 指向哪条回答？

**规则原文**：只要求原作者和新作者都收到；码以 api.md 为准。未写 `entityId`。

**本快照 api.md §12**（约第 1026、1028 行）：`new_answer`、`answer_accepted`、`acceptance_changed`、`acceptance_revoked` 的 `entityType` / `entityId`「指向回答」；接收人分别是「新被采纳回答的作者」和「被更换掉的原被采纳回答的作者」。**没有写清 `entityId` 是原回答还是新回答。** 这是文档歧义。

**本快照实现**（`qa-notifier.ts` `acceptanceChanged`）：

- `answer_accepted.entityId`（及 payload.answerId）= `currentAnswerId`（新回答）
- `acceptance_changed` / `acceptance_revoked` 的 `entityId`（及 payload.answerId）= `previousAnswerId`（原回答）

这与「接收人是谁就指向谁的那条回答」一致，也与后端口头说明一致，但**口头说明和实现细节不能替代文档明示**。现有 e2e 只断言通知 `type` 与 `recipientId`，没有 HTTP 或 Prisma 断言 `entityId`。前端暂把 `acceptance_changed.entityId` 当作原回答，与本快照实现相符，但在文档写清并补断言之前，不能把该含义写成已确认契约。待最终增量落盘后再做增量复测。

---

## 6. 具体剩余缺项（本快照）

1. **契约歧义待最终增量落盘**：采纳隐藏/软删回答在本快照为 400，但规则未写状态码；前端 Mock 为 409；已宣布的 §10 修订不在本验收范围。`acceptance_changed.entityId` 文档未写清，测试未断言。
2. **测试缺口**：提问者对他人已隐藏回答的采纳是否 404，本快照无 HTTP 用例。`qa-state` 中「其它归档例外不变」标题未实际断言退出/移除/增删老师/转让/删课（这些可能仍由较旧的 courses / members 用例覆盖，本文件本身没有补上）。部分通知类型的「可被 GET /notifications 读取」未逐类用 HTTP 断言。
3. **明确排除、不在本轮交付**：附件归属校验、教师队列、统计。错误表已标明 `ATTACHMENT_INVALID` 当前未实现。这些未通过不阻本轮问答/通知/搜索联调门禁，但也**不能**解释为整体上线通过。
4. **活动源码已偏离本快照**：取快照后 `api.md`、`questions.service.ts`、`qa-state.e2e-spec.ts` 的 mtime 已更新。本报告不对那些改动做结论。不要在增量完成前反复复制活动源码当新基线。
5. 前端自定文案等（如「（未发布）」标签、将自己回答上的取消采纳按钮一并隐藏）不在本后端验收范围。

未在本快照实现或测试中发现与规则原文直接冲突、且已有最小复现的功能性失败（指定三文件 87/87、等价全量 694/694、build/tsc 均为 0）。因此本节以契约歧义、测试缺口和范围排除为主，而不是开出新的实现缺陷单。若最终增量把采纳隐藏改为 409 却未同步错误表 / §10 / 测试，或 `entityId` 仍不落盘，届时再按补交树登记。

---

## 7. 是否放行「本轮真实接口联调」

**对本快照：可以，作为本轮问答 / 通知 / 搜索真实接口联调的后端基线。**

依据：隔离库独立复跑通过；指定三文件 87 条与交验清单一致；全量等价 694 通过；`build` / `tsc` 退出码 0；通知与搜索 HTTP 已挂上并有权限/泄露方面的正式断言；NTF-020 / SRCH-015 在本快照可记为通过；15.8 / 15.9 的状态机、隐藏 PATCH status 按角色、归档仅单独 `status: active`、改采/取消通知的类型与接收人，均有实现与测试对照原文。

约束：

- 联调对象必须是**本快照行为**（或与之等价且经过增量复测的后续交验树）。正在改写的原目录、以及「694 之后仍将改 §10」的增量，**不能**视为已放行。
- 联调时按本快照落盘契约处理隐藏/软删采纳（老师可见为 **400** `INVALID_STATE`，不可见为 **404**），不要按前端 Mock 的 409 来判本快照。`entityId` 先当文档未写清，待补交。
- 附件归属、教师队列、统计未验收。**不得声称整体上线通过。**

---

## 8. 本轮未做的事

- 未修改 `/workspace/dayi-qa/backend` 原件（测试与 build 均在副本）。
- 未修改前端、`/workspace/dayi-qa/shared`、`PROGRESS.md`、`defects.md`。
- 未与其他 agent 联络，未建 Page，未修复任何代码。
