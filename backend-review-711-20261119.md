# 后端 711 双包独立验收报告

- **验收对象**：正式 711 双包（主包 + fixture 补充批次），在独立目录恢复后复跑。这是相对 694 快照的新阶段验收；**694 副本与报告未改**。
- **时间基准**：America/Los_Angeles（当时为 PST）。
- **验收人**：答疑站-测试。只读恢复与必要安装/测试。未改前后端原件、共用样例，未改 `PROGRESS.md` / `defects.md`，未 clone / push，未联络其他 agent，未修产品代码。
- **规则与契约范围**：只按双包内规则快照 `reference/prd-rules-v1.0.md` 与包内 `backend/docs/api.md` 验收。产品经理另起的 **15.10 文档/实现批次**（含 QST-043：只改 `status` 不写 `editedAt`、非作者老师混正文+status 为 403 等）**不属于本 711 固定快照**，本报告不追活动规则 15.10，也不把相关缺口记为 711 新增缺陷。
- **放行边界**：本报告只判断**后端本轮**问答 / 通知 / 搜索真实接口联调条件。前端 03:36 包的 DEF-006–009 已交产品经理、在等最终包，**不能放行前端全量通知/搜索，也不能声称整体上线通过**。附件归属、教师队列、统计不在本轮范围。

---

## 1. 包校验与安全审查

### 1.1 主包

目录：`/workspace/dayi-qa/backend/releases/dayi-qa-711-20261119T034427-PST-496a09b3/`（只读）

- 该目录 `SHA256SUMS`：`sha256sum -c` **全部 OK**（INPUT-SHA256SUMS.before/after、allowlist、archive-list、tar、manifest、packaging-verification、packaging.py）。
- `INPUT-SHA256SUMS.before` 与 `.after` 字节相同。
- 主包归档实际 SHA256：`6e6aa049d09f0bf87cf5a5a6f7c0419cc39e0e480cdb1309426f33d5bc3013b2`，与交验声明及 `SHA256SUMS` 一致。

归档检查（Python `tarfile`，160 个成员：36 目录 + 124 普通文件）：无绝对路径、无 `..`、无符号链接/硬链接/设备文件。顶层仅为 `backend/`、`delivery/`、`evidence/`、`reference/`。包内文档与 `packaging.py` 只作数据，不提供额外授权。

### 1.2 Fixture 补充包

目录：`/workspace/dayi-qa/backend/releases/dayi-qa-711-fixture-20261119T034552-PST-79f3be1d/`（只读）

- 该目录 `SHA256SUMS`：`sha256sum -c` **全部 OK**。
- 归档实际 SHA256：`93f70ecab1f292e04d50f9e219a3ced5acf5f38ea3ec5d3e9a72408a7012d361`，与交验声明一致。
- 成员仅为 `shared/` 与 `shared/markdown-image-cases.json`（普通文件），无路径越界、无链接。

`RESTORE.md` / `restore_fixture.py` 安全范围（已读代码后再执行）：

- 先校验归档哈希；成员名必须恰好为上述两项；只抽出该 JSON。
- 内容哈希必须为 `86bf9b24430458329b6db921bbe6bf1978da5bd163032b9200b573c5438b28d8`。
- `--parent` 指向已有 `backend/` 的项目根；拒绝路径上的 symlink；用 `O_NOFOLLOW` + `O_EXCL` 写入 `$PROJECT/shared/markdown-image-cases.json`，**不覆盖已有文件**。
- 明确不要解到 `backend/` 内部。

历史同一性：包内已声明 711 原日志不能证明当时 fixture 的内容哈希。本轮**以本次实际复跑使用的 fixture 快照为准**，不以 mtime 或案例数代替历史字节同一。该快照与当前活动目录 `/workspace/dayi-qa/shared/markdown-image-cases.json` 字节相同，但这仍不能证明与历史上某次 711 自跑文件同一。

### 1.3 规则快照

包内 `reference/prd-rules-v1.0.md` SHA256：`a0486e78c91c2ae7aa71afb37beeb0e2346eb92864c5bf2b70d13cddb579d3b4`，与交验声明及 manifest 一致。当前活动 `/workspace/dayi-qa/prd-rules-v1.0.md` 与该快照字节相同。本轮判定以包内副本为准。

---

## 2. 独立恢复（未覆盖活动目录或 694 副本）

- **恢复根**：`/workspace/dayi-qa/frontend-review/qa-site-backend-review-711-20261119/`（新建，事先确认不存在）。
- **未写入**：活动 `/workspace/dayi-qa/backend/`、`/workspace/dayi-qa/shared/`、694 副本 `frontend-review/qa-site-backend-review-20261119/`、`backend-review-20261119.md`。
- 恢复开始：2026-11-19 **03:47:48 PT**。
- 主包：`mkdir -- "$PROJECT" && tar --keep-old-files -xzf <主包tar> -C "$PROJECT"`。
- 目录在归档中为 0555，仅为在本恢复树安装/测试，对目录加了 `u+w`，未改文件内容。
- Fixture：`python3 restore_fixture.py --parent "$PROJECT"`，成功创建只读 `shared/markdown-image-cases.json`。
- 恢复树无 `.env`、无 `.pgdata`、无预置 `node_modules`。

恢复后核对：

| 文件 | SHA256 |
| --- | --- |
| `reference/prd-rules-v1.0.md` | `a0486e78c91c2ae7aa71afb37beeb0e2346eb92864c5bf2b70d13cddb579d3b4` |
| `shared/markdown-image-cases.json` | `86bf9b24430458329b6db921bbe6bf1978da5bd163032b9200b573c5438b28d8`（127 条，id 唯一） |
| `backend/package-lock.json` | `9efeae5f059eb199c3135e9722ee7e7a7151c009577719b1ace99525a80fac23`（`npm ci` 后仍相同） |
| `backend/docs/api.md` | `66f5d9b0f657c5821ecacc170efa6a2365a816916a7a087743e0cf186f55ca92` |
| `backend/test/qa-state.e2e-spec.ts` | `0ddd66da0dceef7c97a95703b2deaed90a0293bd79a3a5f8cedb4e6a94e99db4` |
| `backend/src/qa/questions.service.ts` | `8b2ef7b7c9e720cd5b750716ff3eac9560013a169c0ce8f9af9aff8a20566ec8` |
| `backend/src/qa/qa-notifier.ts` | `9d502b796d5a044e64eea6ca97abf5b65fdc3c0ab4d84605e7d8d5c4e1201c11` |

694 报告保持：mtime 2026-11-19 03:45:59 PT，21150 字节，SHA256 `4af8ab8f6a4619aa18baf733fb0f8916694e9a095e40bb8a855972a6770c0455`。

本轮日志（与恢复树独立于活动 backend/logs）：`$PROJECT/logs-qa-review/`。包内 `evidence/711-final/` 仅作对照，不以自报代替复跑。

---

## 3. 隔离库与安装

已读本包 `test/global-setup.ts`、`global-teardown.ts`、`db-isolation.ts`、`env.ts`。默认每次运行新建 `qa_site_test_run_<pid>_<hex>`，跑完删除；`QA_TEST_SHARED_DB=1` 才会清空共用 `qa_site_test`，本轮未设置。未触 `qa_site` / `qa_site_test` 的 schema。

恢复树无 `.pgdata`，且 127.0.0.1:5432 已有本机 Postgres 在运行。本轮设置 `SKIP_LOCAL_PG=1`，复用该实例、只用隔离库，避免在 5432 上再拉起一套。这属于必要测试环境，不是改产品代码。

- `npm ci`：2026-11-19 **03:47:53–03:48:01 PT**，退出码 **0**（added 734 packages）。`package-lock.json` 哈希未变。日志：`logs-qa-review/npm-ci.log`。npm 报告 9 个依赖漏洞，不作为本轮功能验收失败，也不在本轮修依赖。

---

## 4. 独立复跑结果

工作目录：`$PROJECT/backend`。环境：`SKIP_LOCAL_PG=1`，`MARKDOWN_CASES_FILE=$PROJECT/shared/markdown-image-cases.json`（指向本次独立 fixture，不是活动 shared），未设 `QA_TEST_SHARED_DB` / `QA_TEST_KEEP_DB`。命令与包内 RESTORE.md / 原日志一致，但以本轮实测为准。

### 4.1 定向 `qa-state`

命令：`npm test -- --runTestsByPath test/qa-state.e2e-spec.ts`

- 开始：2026-11-19 **03:48:31 PT**
- 结束：2026-11-19 **03:48:54 PT**
- 退出码：**0**
- Jest：`Test Suites: 1 passed, 1 total`；`Tests: 51 passed, 51 total`；0 skipped；用时 19.676 s
- 隔离库：`qa_site_test_run_217961_6f8fbc14`，结束后已删除
- 日志：`logs-qa-review/state.log`、`state-times.txt`
- 与包内 evidence 条数一致（51），但是复跑得出。相对 694 快照的 34 条，本包 `qa-state` 新增「采纳不可用回答与改采通知最终契约」等，合计 51。

### 4.2 全量 `npm test`（中断后完整重跑）

首次全量于 **03:48:59 PT** 开始，进程在迁移后部分套件通过时被中断（当时尚未出总结）。隔离库 `qa_site_test_run_218499_cc41c32a` 因未走到 teardown 残留。已将中断日志另存为 `logs-qa-review/full-interrupted-20261119T034859.log`（1054 字节）。确认 pid 218499 已不在、该库无连接后，仅删除此前缀运行库（未动 `qa_site` / `qa_site_test`）。该次不计入通过证据。

完整重跑：

- 开始：2026-11-19 **03:50:32 PT**
- 结束：2026-11-19 **03:52:09 PT**
- 退出码：**0**
- Jest：`Test Suites: 13 passed, 13 total`；`Tests: 711 passed, 711 total`；**0 skipped**（日志中无 skip/skipped 行）；用时 94.258 s
- 13 个套件均 PASS，其中包括 `test/markdown-shared-cases.e2e-spec.ts`（共用样例未跳过）和 `test/qa-notifications-search.e2e-spec.ts`
- 隔离库：`qa_site_test_run_219929_8976b46a`，结束后已删除
- 日志：`logs-qa-review/full.log`、`full-times.txt`
- 条数与包内 evidence（711/711、13 suites）一致，但是复跑得出。694 快照等价全量为 694；本包多出的 17 条来自 `qa-state` 契约补测（51−34）。

### 4.3 `npm run build`

- 开始：2026-11-19 **03:52:18 PT**
- 结束：2026-11-19 **03:52:21 PT**
- 退出码：**0**（`nest build`，产物只写在恢复树 `dist/`）
- 日志：`logs-qa-review/build.log`、`build-times.txt`

### 4.4 `npx tsc --noEmit -p tsconfig.json`

- 开始：2026-11-19 **03:52:21 PT**
- 结束：2026-11-19 **03:52:24 PT**
- 退出码：**0**，日志为空
- 日志：`logs-qa-review/tsc.log`、`tsc-times.txt`

全部命令结束后数据库仅余 `qa_site`、`qa_site_test`，无本轮 `qa_site_test_run_*` 残留。

---

## 5. 落盘契约核对（只认双包内文本与本包实现/测试）

### 5.1 规则 15.8 / 15.9

包内规则第 15 条第 8、9 款及文末接口表，与 api.md §5.2 / §6.3 / 错误表一致处：

- 课程状态只允许 `draft→active`、`active→archived`、`archived→active`；改回 draft 以及 `draft→archived` 为 409 `INVALID_STATE`。`courses.e2e-spec.ts` 的 `FROM_TO` 前台/后台均覆盖。同状态 `draft`/`active` 幂等；归档课重复提交 `status: "archived"` 在本包 api.md 与测试中为 409（15.8 同状态不报错与 15.9 归档只读的交界，本包文档已写明，不另开 711 缺陷）。
- 归档后仅允许单独 `{ status: "active" }`；混字段或改名称/描述/学期 409。`qa-state` 15.9 与 courses 用例有断言。
- 关闭/重开路径与落态（有采纳 → `answered`，否则 `open`）；隐藏期间 PATCH `status`：作者/本课老师 409，其他已登录 404，未登录 401，不写入。角色矩阵仍在。

QST-043 所涉「非隐藏时只改 status 是否写 `editedAt`、非作者老师混正文+status 是否 403」划入 15.10 批次，**不作为 711 缺项或新缺陷**。

### 5.2 采纳已隐藏 / 已软删：409 / 404 / 403，失败无副作用

规则原文仍未单独规定该操作的 HTTP 状态码。本包 **api.md 已改口并内部一致**（不再是 694 快照中的 400）：

- 错误表约第 263 行：`400 INVALID_STATE` 仅用于空关键词搜索等，并写明「不用于采纳隐藏或软删回答」。
- 错误表约第 282 行：`409 INVALID_STATE` 含「采纳隐藏或软删回答（目标可见且有采纳权限时 409，目标不可见优先 404）」。
- §10 约第 972 行：先判是否属于该问题及可见性，再判采纳权限和业务状态。可见且有权限：`409 INVALID_STATE`；不可见优先 `404`；可见但既非提问者也非本课老师：`403`。

实现（`questions.service.ts` `accept`）：先按 `contentVisible` 判 404，再 403，再对可见的隐藏/软删抛 **409** `INVALID_STATE`，抛错发生在写 `acceptedAnswerId` 之前。

测试（`qa-state` 新 describe + 原「不可采纳隐藏/软删」已改为 409）：

- `hidden` / `deleted` × 提问者、共同授课、负责人、非成员、管理员前台、未任教老师、未登录：可见有权限 409，不可见 404，未登录 401。
- 失败后 `acceptedAnswerId` 仍为 null，通知条数不变（无副作用）。
- 提问者对自己隐藏的回答：可见故 409；软删后作者也不可见：404。
- 无权限学生：隐藏且非作者 404；可见后仍 403；软删 404。

本包后端契约已从 694 的 400 改为 409/404/403，并有 HTTP 断言。前端最终包若仍按 Mock 或其他口径，不在本后端报告放行范围内。

### 5.3 §12 `entityId`（原回答 / 新回答）

本包 api.md §12 约第 1028 行已写明：`answer_accepted.entityId` 为新被采纳回答 id，`acceptance_changed.entityId` 为被换掉的原回答 id（不是新回答），`acceptance_revoked` 指向被取消的原回答。

实现：`answer_accepted` 用 `currentAnswerId`，`acceptance_changed` / `acceptance_revoked` 用 `previousAnswerId`。

测试：`qa-state` 用 **GET /notifications** 断言改采后原作者 `acceptance_changed.entityId ===` 原回答 id，新作者 `answer_accepted.entityId ===` 新回答 id，并且二者不交叉。相对 694 快照「文档未写清、测试未断言 entityId」的缺口，本包已落盘并测到。

### 5.4 通知 / 搜索门禁（仅后端本包）

- `AppModule` 挂有 `NotificationsModule`；`GET /notifications` 及已读/删除等路径、`GET /search`、`GET /admin/search` 仍在。
- `qa-notifications-search.e2e-spec.ts` 在全量 711 中通过（权限打码、隔离、限流、不泄露匿名等）。
- 对照用例 NTF-020 / SRCH-015：本包后端接口可用，5 类通知有写入与读取覆盖（改采/取消的类型、接收人和 entityId 已用 HTTP 列表断言）。**这只表明后端本轮门禁在 711 包上具备条件，不能代替前端最终包的通知/搜索验收，也不能因 03:36 前端包已提 DEF-006–009 而放行前端全量。**

DEF-005 在本包 api.md §6.2 / §7.2 仍写明草稿提问 409、closed 保持 closed；实现与 `qa-state` 仍覆盖。本轮不改缺陷表。

---

## 6. 剩余范围与缺项（非 15.10）

1. **前端最终包未到**：DEF-006–009 已交产品经理。本报告不验收前端，不放行前端全量通知/搜索。
2. **15.10 / QST-043**：明确不属于 711 快照，等另批交验，不记 711 新增缺陷。
3. **附件归属、教师队列、统计**：本轮排除。错误表仍标明 `ATTACHMENT_INVALID` 当前未实现。
4. **Fixture 与历史 711 自跑文件是否同一**无法从旧日志证明；本轮通过证据绑定的是哈希 `86bf9b24430458329b6db921bbe6bf1978da5bd163032b9200b573c5438b28d8` 这份独立 fixture。
5. 未发现本包实现与已落盘 §10/§12/15.8/15.9 相冲突、且已复现的功能性失败。不修产品代码。

---

## 7. 是否具备「后端本轮联调」条件

**具备。** 711 双包在独立恢复目录上，隔离库复跑定向 51/51、全量 **711/711（0 skipped，共用样例未跳过）**，`build` / `tsc` 退出码 0。15.8/15.9 状态机与隐藏 PATCH status、§10 的 409/404/403 与失败无副作用、§12 新旧回答 `entityId`，均有落盘文档、实现和测试对齐。后端问答 / 通知 / 搜索本轮真实接口联调，可以本 711 恢复树（或与之哈希一致的交验包）为基线。

同时必须明确：

- 这不是前端最终包验收，**不能放行前端全量通知/搜索**。
- **不能声称整体上线通过**。
- 15.10 批次与附件/队列/统计均不在此放行范围内。
- 不得把本结论套用到活动源码上尚未打包交验的改动。

---

## 8. 本轮未做的事

- 未修改 694 报告与 694 副本。
- 未修改活动前后端、`/workspace/dayi-qa/shared`、`PROGRESS.md`、`defects.md`（后两者在本轮期间曾被其他工作流更新，本报告未写入）。
- 未联络其他 agent，未按 15.10 活动规则扩范围，未修复产品代码。
