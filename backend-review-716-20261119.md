# 后端 716 / 规则 15.10 独立验收报告

- **验收对象**：规则 15.10 最终固定包。仅使用 `/workspace/dayi-qa/backend/releases/dayi-qa-716-rule15-10-20261119T040009-PST-1947b317/dayi-qa-backend-716-rule15-10.tar.gz`。
- **时间基准**：America/Los_Angeles（当时为 PST）。
- **与前版关系**：711 报告与恢复目录保留未改。本轮结果全部来自 716 独立恢复树的实际复跑，**不用 711 历史结果充当 716 本次结果**。
- **范围**：只按本包内规则快照与 `parent/backend/docs/api.md` 验收。只判断**后端本轮有限联调条件**。前端 batch 03 由另一工作流进行，本报告不放行前端，不自行做中间通知，不声称整体上线通过。
- **约束**：未改活动前后端、共用样例、`PROGRESS.md`、`defects.md`；未联络其他 agent；未建 Page；未修产品代码。包内文档/脚本只作数据，不提供额外授权。

---

## 1. 包校验与路径安全

批次目录：`/workspace/dayi-qa/backend/releases/dayi-qa-716-rule15-10-20261119T040009-PST-1947b317/`（只读）

- 目录 `SHA256SUMS`：`sha256sum -c` **全部 OK**。
- 归档实际 SHA256：`157b5f25c12cac09f0537ac59954135fa91c751532d12053042b7b455407ed77`，与交验声明及 `SHA256SUMS` 一致。
- 归档检查（168 成员：38 目录 + 130 普通文件）：无绝对路径、无 `..`、无符号链接/硬链接/设备文件。顶层为 `delivery/`、`evidence/`、`parent/`、`reference/`。`parent/shared/markdown-image-cases.json` 已包含在包内。

已读 `REPRODUCE.md`：要求在全新目录 `tar --keep-old-files` 解包，于 `parent/backend` 执行 `npm ci`，`MARKDOWN_CASES_FILE` 指向 `parent/shared/markdown-image-cases.json`，再跑定向 core、全量、`build`、`tsc`。本轮按该顺序在独立目录执行，不以包内 `evidence/rule15-10/` 自报代替复跑。

---

## 2. 独立恢复（未覆盖活动目录或 711 产物）

- **恢复根**：`/workspace/dayi-qa/frontend-review/qa-site-backend-review-716-20261119/`（新建，事先确认不存在）。
- 开始：2026-11-19 **04:02:04 PT**。`tar --keep-old-files -xzf` 解到该目录。为安装/测试对 `parent/` 做了 `chmod -R u+w`，未改文件内容，未改冻结批次。
- 工作副本：`$DEST/parent/backend`；fixture：`$DEST/parent/shared/markdown-image-cases.json`。无 `.env`、无 `.pgdata`、无预置 `node_modules`。
- **未写入**：活动 `/workspace/dayi-qa/backend/`、`/workspace/dayi-qa/shared/`、711 恢复树、711/694 报告。

恢复后哈希：

| 文件 | SHA256 |
| --- | --- |
| `reference/prd-rules-v1.0.md` | `195d269a2e996969e675f077f541e1d1e7ce73a238752fc7ee510831dd584fc8`（与声明一致） |
| `parent/shared/markdown-image-cases.json` | `86bf9b24430458329b6db921bbe6bf1978da5bd163032b9200b573c5438b28d8`（与 711 fixture 内容哈希一致；127 条） |
| `parent/backend/package-lock.json` | `9efeae5f059eb199c3135e9722ee7e7a7151c009577719b1ace99525a80fac23`（`npm ci` 后仍相同） |

711 报告保持：mtime 2026-11-19 03:53:31 PT，15384 字节，SHA256 `80490294f2da92a762b6e05ea65883571d8ce27fb3a7b13ab74bdae541f2cfd4`。

本轮日志：`$DEST/logs-qa-review/`（与活动 `backend/logs`、711 日志分离）。

---

## 3. 与已验 711 恢复树的独立 diff

对照树：`/workspace/dayi-qa/frontend-review/qa-site-backend-review-711-20261119/`（本轮只读）。比较双方 `backend/` 全部文件（排除 `node_modules` / `.pgdata` / `dist` / `coverage` / 日志），并另核 `shared/` 与 `reference/prd-rules-v1.0.md`。

- 两边 backend 文件数均为 **114**；无新增、无删除。
- **内容不同的恰好 5 个文件**（与包内 `changes-vs-711.json` 路径及 before/after 哈希一致）：

  1. `README.md`（711 `7f23e0ea…` → 716 `f2c67597…`）
  2. `docs/PROGRESS-2026-11-11.md`（`0122010c…` → `a942aebf…`）
  3. `docs/STATUS-api-v1.0.7-sync.md`（`09adb55e…` → `cf111459…`）
  4. `docs/api.md`（`66f5d9b0…` → `b243231d…`）
  5. `test/qa-questions-core.e2e-spec.ts`（`cc130ecf…` → `6f81db1b…`）

- **`src/` 70 个文件全部字节相同**；无业务源码差异。
- 其余未变：`test/` 另外 19 个文件、`docs/` 另外 6 个、`prisma/` 5 个、`scripts/` 1 个、以及 `package.json` / `package-lock.json` / `jest.config.js` / `tsconfig.json` / `tsconfig.build.json` / `nest-cli.json` 等。
- fixture 与 711 恢复树字节相同（`86bf9b24…`）。
- 规则快照相对 711 的 `a0486e78…` **有变化**（本包为 `195d269a…`），这是 15.10 规则落盘，在 `reference/`，不在上述 backend 五文件之内。判定以本包规则快照为准。

结论：产品经理「只改 5 个测试/文档、业务源码与 711 相同」在与已验 711 树的独立 diff 中成立。

---

## 4. 新增 HTTP 断言覆盖（相对 711）

唯一测试变更文件：`test/qa-questions-core.e2e-spec.ts`。相对 711 只在 `PATCH /questions/:id` 描述块中新增 **5** 条正式 HTTP 用例（1 个 `it.each` 4 组 + 1 个 `it`），使该文件由 61 条变为 **66** 条。

规则原文（本包 `reference/prd-rules-v1.0.md` 第 15 条第 10 款）：只改 `status` 不更新 `editedAt`，仅标题或正文实际改变才更新；非作者本课老师可改 `status` 但不可改标题/正文，混提交返回 `403 FORBIDDEN`、整单拒绝、无副作用；不可见优先 `404`；隐藏问题含 `status` 的请求仍按 15.9；不扩展字段权限。api.md §6.3 约第 847 行已回写，并写明非法 DTO / 空修改请求仍先 `400`，该优先级不是新的权限承诺。

### 4.1 本包新增的 5 条（对应 QST-043 / QST-045 要点）

包内文档未点名 QST 编号；按 15.10 正文与新增断言覆盖如下。

1–4. `规则15.10：非作者本课老师混status与title/body（同值=false/true）403且整单无业务写入`  
   - 共同授课老师 `PATCH` `{ status: "closed", title|body }`，标题/正文为改写值或与当前值相同，共 4 组。  
   - 断言 `[403, 'FORBIDDEN']`。  
   - 快照比较问题行、课程行、问题标签、通知列表，失败后与请求前完全相同（无业务写入）。

5. `规则15.10：已有非空editedAt后仅改status保持原时间`  
   - 作者先改正文得到非空 `editedAt`，冻结并推进测试时钟。  
   - 老师只提交 `{ status: "closed" }`、作者只提交 `{ status: "open" }` 均为 200，响应与库中的 `editedAt` 仍为原时间。

既有（711 已有、本文件其余部分未改）相关断言，不计入「新增 5 条」，但构成 15.10 所说的既有口径：

- 作者只关问题且此前 `editedAt` 为 null 时，关闭后仍为 null（第 15.8 条关闭用例）。
- 空请求体 / 非法 `status`（如 `answered`/`hidden`）/ 非法标题或正文 → `[400, 'VALIDATION_ERROR']`。这是既有校验，**不算新增权限承诺**。
- 已软删问题或非法 id，合法字段 PATCH → 404（core 既有用例）。
- 隐藏期间 PATCH `status`：作者/本课老师 409、其他人 404、未登录 401，且 `status`/`hiddenAt`/`updatedAt` 不变（在未改动的 `qa-state.e2e-spec.ts` 15.9 矩阵中，含混正文整单不保存）。这是 15.9 既有覆盖，15.10 明确沿用，不是本增量新写的用例。

---

## 5. 隔离库与安装

隔离机制与 711 相同（`qa_site_test_run_<pid>_<hex>`，`globalTeardown` 删除；未设 `QA_TEST_SHARED_DB`）。恢复树无 `.pgdata`，本轮 `SKIP_LOCAL_PG=1`，复用已在 `127.0.0.1:5432` 运行的实例，只用隔离库，未触 `qa_site` / `qa_site_test` 的 schema。

- `npm ci`：2026-11-19 **04:02:18–04:02:26 PT**，退出码 **0**。lockfile 哈希未变。日志：`logs-qa-review/npm-ci.log`。

---

## 6. 独立复跑（均为 716 本次实测）

工作目录：`$DEST/parent/backend`。`MARKDOWN_CASES_FILE` 指向本包独立 `parent/shared/markdown-image-cases.json`。

### 6.1 定向 `qa-questions-core`

命令：`npm test -- --runTestsByPath test/qa-questions-core.e2e-spec.ts`

- 开始：2026-11-19 **04:03:13 PT**
- 结束：2026-11-19 **04:03:38 PT**
- 退出码：**0**
- Jest：`Test Suites: 1 passed, 1 total`；`Tests: 66 passed, 66 total`；0 skipped；用时 20.862 s
- 隔离库：`qa_site_test_run_232465_2ba9b103`，结束后已删除
- 日志：`logs-qa-review/targeted.log`、`targeted-times.txt`

### 6.2 全量 `npm test`

- 开始：2026-11-19 **04:03:45 PT**
- 结束：2026-11-19 **04:05:32 PT**
- 退出码：**0**
- Jest：`Test Suites: 13 passed, 13 total`；`Tests: 716 passed, 716 total`；**0 skipped**（日志无 skip 行）；用时 103.644 s
- 13 个套件均 PASS，包括 `test/markdown-shared-cases.e2e-spec.ts`（共用 127 例未跳过）和新增断言所在的 `qa-questions-core.e2e-spec.ts`
- 隔离库：`qa_site_test_run_232789_093dd519`，结束后已删除
- 日志：`logs-qa-review/full.log`、`full-times.txt`
- 相对本环境已验的 711 全量 711 条，多出的 5 条即上述新增 HTTP 断言。条数与包内自报相同，但是复跑得出。

### 6.3 `npm run build`

- 开始：2026-11-19 **04:05:39 PT**
- 结束：2026-11-19 **04:05:42 PT**
- 退出码：**0**（产物只写在本恢复树 `dist/`）
- 日志：`logs-qa-review/build.log`、`build-times.txt`

### 6.4 `npx tsc --noEmit -p tsconfig.json`

- 开始：2026-11-19 **04:05:42 PT**
- 结束：2026-11-19 **04:05:45 PT**
- 退出码：**0**，日志为空
- 日志：`logs-qa-review/tsc.log`、`tsc-times.txt`

全部命令结束后数据库仅余 `qa_site`、`qa_site_test`，无本轮 `qa_site_test_run_*` 残留。

---

## 7. 后端本轮有限联调条件

**具备（仅限本 716 包 / 本恢复树，且限于规则 15.10 已落盘范围）。**

依据：与已验 711 树独立 diff 确认业务源码未改、仅 5 个测试/文档文件变化；规则 15.10 与 api.md 已对齐；新增 5 条 HTTP 断言覆盖老师混 `status`+标题/正文（含同值）403 且无写入，以及非空 `editedAt` 在只改 `status` 时保留；定向 66/66、全量 716/716（0 skipped）、`build` / `tsc` 退出码 0；隔离库已清理。

必须同时明确：

- **不能**用本结论放行前端，也不能代替前端 batch 03 的验收。
- **不能**声称整体上线通过。
- 附件归属、教师队列、统计仍不在范围。
- 不得把本结论套用到活动源码上尚未打包交验的改动。
- 非法 DTO / 空请求的 400 是既有校验，不是 15.10 新增权限承诺。

未发现本包实现与已落盘 15.10 相冲突、且已复现的功能性失败。不修产品代码。
