# 前端 batch02 独立验收报告（通知/搜索补齐包）

- **验收对象**：`/workspace/qa-site-frontend-20261119-batch02.zip`（250646 字节，mtime 2026-11-19 03:49:24 PT，America/Los_Angeles，sha256 `11aa607a852170ac2498cc88c1d7fad4586076b409c461db7452e1e036479519`）。这是 **batch02** 固定包。此前 03:36 PT 的 `/workspace/qa-site-frontend.zip`（240970 字节，sha256 `1349bbc1077a64d0c232f084e8b8762001624b38e9852e5566f5f8a6cf382f11`）是更早的过程包，**不再称作 batch02**。
- **manifest**：`/workspace/qa-site-frontend-20261119-batch02.manifest.md`（6815 字节，sha256 `210299d92a0a57a86bbb8c8a3e19e9f97f3416622257600a3926620d10445ed9`，与交验声明一致）。
- **文档快照**：`/workspace/qa-site-frontend-20261119-batch02-docs/`
  - `prd-rules-v1.0.md`：54795 字节，mtime 2026-11-19 03:31:39 PT，sha256 `a0486e78c91c2ae7aa71afb37beeb0e2346eb92864c5bf2b70d13cddb579d3b4`（含第 15.8、15.9 条，**不含**第 15.10 条）
  - `api.md`：130004 字节，mtime 2026-11-19 03:39:22 PT，sha256 `66f5d9b0f657c5821ecacc170efa6a2365a816916a7a087743e0cf186f55ca92`
- **补充证据（前端提供，本轮核 hash）**：`/workspace/qa-site-frontend-20261119-batch02-review-evidence.md`，sha256 `94c2a2a55a876a91a56def6a63851b6dc377d1d4bae7d802a152a19c618db8d7`，与声明一致。只作对照，不代替本轮独立复跑。
- **独立副本**（不改 zip / 不改活动源码）：`/workspace/dayi-qa/frontend-review/qa-site-frontend-retest-batch02-20261119/`（解压 103 个文件；关键文件 hash 与 manifest 一致，见下）。
- **判定依据**：本批固定 **a048 规则 + 本批 api 快照**。不用第 15.10 条（hash 195d…）重判本包。后端 711 双包独立验收已完成（`/workspace/dayi-qa/backend-review-711-20261119.md`），以 711 包内 a048 规则为**后端**有限联调基线，**不能**把后端通过等同前端全量或整体上线。
- **方法**：在独立副本执行 `npm ci` 与包内 scripts；另写 QA 专用脚本（仅位于副本 `qa-scripts/`，未改产品代码原件）。下列结果均为本地 Mock / 静态检查，**不是浏览器页面实测，也不是真实接口联调通过**。
- 验收时间：2026-11-19 03:54–03:58 PT。未联络其他 agent，未建 Page，未改用例文件。

---

## 1. 包校验

| 项 | 声明 | 本轮实测 | 结果 |
| --- | --- | --- | --- |
| zip 大小 / sha256 | 250646 / `11aa607a…79519` | 250646 / `11aa607a852170ac2498cc88c1d7fad4586076b409c461db7452e1e036479519` | 一致 |
| manifest sha256 | `210299d92a…45ed9` | `210299d92a0a57a86bbb8c8a3e19e9f97f3416622257600a3926620d10445ed9` | 一致 |
| 规则快照 a048 | `a0486e78…d3b4` | 同左 | 一致 |
| api 快照 | `66f5d9b0…ca92` | 同左 | 一致 |
| 补充证据 | `94c2a2a5…8db8d7` | 同左 | 一致 |
| 解压文件数 | manifest：103（已排除 node_modules / .next 等） | 103 | 一致 |

抽查与 manifest 一致的工程文件：`package.json`、`README.md`、`src/mocks/handlers.ts`、`src/lib/api/answers.ts`、`scripts/check-notify-search.ts`、`scripts/check-rule15.ts`。包名 `qa-site-frontend` 0.3.3，KaTeX 0.19.1 + overrides。

---

## 2. 实测命令与结果

工作目录：`/workspace/dayi-qa/frontend-review/qa-site-frontend-retest-batch02-20261119/qa-site-frontend`。日志：同级 `logs-qa-review/`。先 `npm ci`（约 6s，added 516 packages，exit 0），再逐项执行：

| 命令 | 开始（PT） | 退出码 | 耗时 | 结果摘要 |
| --- | --- | ---: | ---: | --- |
| `npm run check:markdown` | 03:55:06 | **0** | 1.863s | 共用样例 **127/127** 通过；另有 hasExternalImages 123/123、插图片段 9/9。`All markdown checks passed` |
| `npm run check:katex` | 03:55:08 | **0** | 0.992s | 直接渲染 5/5，MarkdownViewer 管线 10/10。`All KaTeX checks passed` |
| `npm run check:moderation` | 03:55:09 | **0** | 0.730s | **125/125** 通过 |
| `npm run check:rule15` | 03:55:09 | **0** | 0.782s | **106/106** 通过 |
| `npm run check:notify-search` | 03:55:10 | **0** | 0.723s | **57/57** 通过 |
| `npm run check`（上述五项串联） | 03:55:11 | **0** | 5.247s | markdown 127/127、katex 通过、moderation 125/125、rule15 106/106、notify-search 57/57 |
| `npm run lint`（eslint） | 03:55:16 | **0** | 4.165s | 无输出即成功。另用 `npx eslint -f json` 计数：**91 个文件，0 error，0 warning** |
| `npm ls katex --all` | 03:55:20 | **0** | 0.414s | 仅 `katex@0.19.1`（rehype-katex、micromark-extension-math 均为 deduped） |
| `npm run build` | 03:55:21 | **0** | 8.089s | Next.js 16.4.6（Turbopack），`Compiled successfully in 3.5s` |
| QA 专用 `node --import ./scripts/markdown-check-register.mjs ../qa-scripts/verify-batch02-defs.ts` | 03:58:34 | **1** | 0.662s | **18/20** 通过；2 项失败见第 4 节（隐藏期间老师混 title/body+status 实为 403 FORBIDDEN，期望 409 INVALID_STATE） |

以上为**本副本当场复跑**的退出码与条数，不用前端自报、不用旧 03:36 结果、不用后端 694/711 结果代替。

---

## 3. DEF-006–009（相对 03:36 包：本批已修复）

缺陷原登记对象是 03:36 过程包。本轮在 batch02 独立副本上，结合包内 `check:notify-search`（57/57）与 QA 专用脚本，结论如下。

| 缺陷 | 03:36 | batch02 实现 | 包内测试 | 本轮 QA 脚本 | 本批结论 |
| --- | --- | --- | --- | --- | --- |
| DEF-006 `new_comment` | 追问创建不写通知 | `emitCommentNotifications` 已写入 | 已覆盖 | 2/2 PASS（问题上/回答下接收人，不通知自己） | **已修复** |
| DEF-007 `member_removed` | 老师移除不写通知 | 老师移除学生时写入；主动退出不写 | 已覆盖 | 3/3 PASS | **已修复** |
| DEF-008 `DELETE /answers/:id` | API/Mock 缺失，软删已采纳无法自动取消采纳 | `deleteAnswer` + `mockAnswers.remove`；老师软删已采纳会取消并补发 `acceptance_revoked` | 已覆盖 | 4/4 PASS（作者 403 ANSWER_LOCKED；老师取消采纳；entityId 为该回答） | **已修复** |
| DEF-009 匿名操作者 actor | list/markRead 可泄露真实 id/姓名 | `serializeActor`：匿名题作者作为 actor 时，学生侧打码为 `isAnonymous: true` 且 id/displayName 为 null；list 与 markRead 均走该序列化 | 包内主要覆盖详情/搜索，**未覆盖「匿名作者采纳 → 学生通知」精确路径** | 6/6 PASS：list/markRead actor 打码，JSON 不含 `u-zhang` / 姓名 / 邮箱 | **实现已修复**；包内回归仍缺该精确路径（前端补充证据与本轮脚本已补测，不作未修复） |

匿名、通知不可见打码、搜索权限：本轮依据 Mock 脚本与源码核证，**不是浏览器页面实测**。`check:notify-search` 含跨角色隐私、隐藏/软删后再采纳的 409/404 不泄露正文、改采 entityId、搜索课程范围与匿名不泄露等断言，57/57 通过。QA 脚本另核 list/markRead 打码及离开/移除后的 `member_removed` 文案。

---

## 4. 本批新缺陷：隐藏期间老师混提交 status 先走 403（相对 15.9 / api 快照）

QA 脚本失败 2 项（exit 1，18/20）：

- 隐藏期间老师混 `body+status`：实际 **403 FORBIDDEN**，期望 **409 INVALID_STATE**
- 隐藏期间老师混 `title+status`：实际 **403 FORBIDDEN**，期望 **409 INVALID_STATE**
- 对照通过：作者混提交为 409；混提交后 status 仍为 hidden，正文/标题/editedAt 不变；其他学生 404

**源码证据**（副本 `src/mocks/handlers.ts` `updateQuestion`，约第 1845–1856 行）：`hasContent && 非作者` 的 `403 FORBIDDEN`（「老师不能改写学生正文」）写在隐藏期间 `409` 判断之前，故老师混入标题或正文时到不了 15.9 分支。无副作用（数据未改），但**状态码不符合冻结规则**。

**规则依据（a048 快照，不用 15.10 作主键）：**

- 规则第 15.9 条（约第 64 行）：「问题隐藏期间不允许 `PATCH` `status` 关闭或重开：作者及本课老师返回 `409 INVALID_STATE`，其他人仍 `404`。」「此限制只针对 `status`」是指不取消第 9 条第 5 款允许的回答、追问、点赞、采纳，以及作者仅改正文等**不含 status** 的操作；**含 status 的请求仍是在 PATCH status**，作者/老师应为 409。
- 本批 api.md §6.3（约第 845 行）已写明：「该限制也适用于混入正文等字段的请求，整单不写入」；「**非隐藏问题**同一请求里既改正文又改 status 时，老师 403」。可见 403 只适用于非隐藏；隐藏含 status 应 409。

因此这是 **batch02 已有缺陷**，不是「只在 15.10 才出现」的新口径。15.10 事后写「隐藏问题的含 status 请求仍按第 15.9 条」是同一结论的再确认，本报告不以 15.10 重判本包。登记为 **DEF-010**（Open，针对本 batch02 包）。前端补充证据隔离 14 条中的 1 失败与本轮 2 失败一致。后续 batch03 若修复，另作增量报告，**不得用 batch03 通过来改写本包结论**。

---

## 5. 自报缺口分类（原文依据）

均属本包自报、本轮源码核对属实。分类只回答是否阻塞「问答/通知/搜索的有限联调」或属于 MVP 缺口。有限联调的后端基线是已验收的 711 包（a048），不是本前端包冒充全量。

| 缺口 | 现状 | 分类 | 原文依据 |
| --- | --- | --- | --- |
| 学生前台「退出课程」按钮未做 | `leaveCourse` API / Mock 已接通；页面仅有「退出登录」，无独立退课入口 | **不阻塞**有限联调（可用 API/Mock 走退出与旧通知打码）。属 **MVP 课程前台完整性缺口** | 规则第 4 节：「支持学生主动退出」；退出与被移除的通知差异见第 9 节 |
| `DELETE /comments/:id` 未做 | 追问有 hide/unhide/restore；无软删删除 API | **不阻塞**通知五类与搜索的有限联调。属 **MVP 治理缺口**（问答软删路径未齐） | 规则第 9 / 15 条及接口表：老师 `DELETE` 追问即为软删；api.md 变更记录亦列 `DELETE /comments/:id` |
| 管理后台搜索页 UI 未做 | `adminSearch` API 与 Mock 已接通；构建产物无 `/admin/search` 路由，Admin 页未接该入口 | **不阻塞**学生/老师前台搜索有限联调。属 **MVP 管理后台搜索入口缺口** | 规则第 8 节：「管理员全站搜索只在管理后台提供」 |
| 用户删除自己的通知未做 | 有 list / unread-count / read / read-all；`notifications.ts` 与 Mock **无** `DELETE /notifications/:id` | **阻塞完整通知 MVP / NTF-020 所列已文档化删除接口**；不阻塞五类通知的生成、已读与打码这一层有限联调（后端 711 已有该接口，前端 Mock/UI 未接） | 规则第 9 节：「用户可删除自己的通知（软删）」；api.md §12：`DELETE /notifications/:id`，仅本人，软删，204 |
| 搜索限流 31 次循环断言未做 | Mock 已实现每用户每分钟 30 次、第 31 次 `429 RATE_LIMITED`（`SEARCH_MAX_PER_MINUTE = 30`）；本批回归未循环断言 | **不阻塞**有限联调。属 **测试覆盖缺口**，不是实现缺失 | 规则第 15 节性能与限流：搜索同一用户每分钟最多 30 次；超出为 `429 RATE_LIMITED` |

真实问答/通知/搜索联调仍未用本前端包对 711 后端开跑，不得将上述 Mock 回归理解为联调通过。

---

## 6. 建议的有限联调范围（前端本包 × 后端 711）

- 后端基线：已独立验收的 711 双包（报告 `/workspace/dayi-qa/backend-review-711-20261119.md`；state 51/51；全量 13 suites、711/711、0 skipped；build/tsc 通过；隔离库清理；§10 409/404/403 失败无副作用；§12 entityId GET 断言通过）。规则按 711 包内 a048 快照，**不含 15.10**。
- 前端基线：本 batch02 包（`11aa607a…`），用于已修复的通知五类写入（含 `new_comment` / `member_removed` / 软删取消采纳）、读取打码、匿名 actor、前台搜索 Mock 契约。
- **不要**把隐藏期间老师混 title/body+status 按 403 判为通过（应为 409，见 DEF-010）。
- **不要**把本包自报缺口中的删通知、后台搜索 UI、删追问、退课按钮当成已交付。
- **不要**把后端 711 通过写成前端全量通过或整体上线。
- 第 15.10 条（editedAt、可见问题老师 403、不可见合法 DTO 优先 404）属后续用例批次（v2.20），未在本包按 15.10 验收。

---

## 7. 关于 v2.20 的无条件扩大承诺（只报告，本轮不改用例）

v2.20 已视为完成，本轮不编辑用例文件。PM 补充：第 15.10 条「不可见优先 404」只针对**合法 DTO**；非法 DTO 或空请求可能先 400。

QST-045 步骤 2 预期写「已登录但对当前问题不可见的其他人**一律返回 404**」，变更说明与遗留第 5 项亦概括为「不可见优先 404」，**未限定合法 DTO、也未排除非法/空请求先 400**。这构成对 15.10 的无条件扩大承诺，建议下一版收窄措辞，本轮不改 v2.20。该条本就不在 batch02 / 711 冻结验收范围内。

---

## 8. 结论

- 包 hash / manifest / 文档快照核验通过；包内 check / lint / build / katex 清单均退出码 0，条数如上。
- DEF-006–009 在 **batch02** 上已修复（009 的采纳操作者路径由本轮 QA 脚本与补充证据补测通过）。
- **DEF-010 Open**：隐藏期间非作者老师混提交 status 与标题或正文，返回 403 而非 15.9 / api.md §6.3 要求的 409。这是本批缺陷。
- 自报五条缺口按第 5 节分类；删通知阻塞完整通知 MVP，其余主要不阻塞有限联调。
- 本报告不能放行前端全量，也不能声称整体上线。后端 711 通过只构成后端有限联调基线。
