# 前端 batch03 独立增量验收报告

- **验收对象**：`/workspace/qa-site-frontend-20261119-batch03.zip`（251272 字节，mtime 2026-11-19 03:54:51 PT，America/Los_Angeles，sha256 `c4e8a95e1ebdf3a78f518cc848e2bf3062e220362c30f4e8e5376c57ebc8735b`，与交验声明一致）。这是独立最小修复包，**不覆盖** batch02 固定包（`11aa607a…79519`）。不得用本报告改写 `/workspace/dayi-qa/frontend-review-batch02-20261119.md` 的结论。
- **manifest**：`/workspace/qa-site-frontend-20261119-batch03.manifest.md`（7573 字节，mtime 2026-11-19 03:55:32 PT）。
  - 整文件实测 sha256：`ff52d381c9dce943982194430ed5baa050fa974ad12afd689ea4a8f261290a30`。
  - 交验声明的 `121c9f93146f1aa250a92aff36b9f3c4b1cf6f3397cda224845c82f5eec8b332`（7443 字节）是「正文不含文末自述 hash 段」的哈希；本轮按去掉最后一段后的 7443 字节复算，一致。不以整文件 hash 去否定该正文声明，同时记录整文件实测值。
- **文档快照**：`/workspace/qa-site-frontend-20261119-batch03-docs/`
  - `prd-rules-v1.0.md`：55271 字节，mtime 2026-11-19 03:50:09 PT，sha256 `195d269a2e996969e675f077f541e1d1e7ce73a238752fc7ee510831dd584fc8`（含第 15.10 条）。
  - `api.md`：130004 字节，mtime 2026-11-19 03:39:22 PT，sha256 `66f5d9b0f657c5821ecacc170efa6a2365a816916a7a087743e0cf186f55ca92`（与 batch02 快照相同；§6.3 已写隐藏含 status 为 409）。
- **独立副本**（不改 zip / 不改活动源码）：`/workspace/dayi-qa/frontend-review/qa-site-frontend-retest-batch03-20261119/`（解压 103 个文件；抽查关键文件 hash 与 manifest 一致）。相对 batch02 实质变更仅 `src/mocks/handlers.ts`、`scripts/check-rule15.ts`、`scripts/check-notify-search.ts` 与工程 README。
- **判定依据**：本批增量焦点（隐藏混请求优先 409、DEF-009 list/markRead 包内断言）首先对照 **15.9 + api.md §6.3**（该 409 口径在 a048 / batch02 文档快照已存在，不是只在 15.10 才出现）。本批文档虽带 15.10，包内 `check:rule15` 也增补了可见老师混 title+status → 403 等 15.10 断言，**这只记录本包脚本实测，不构成对 batch02 的 15.10 重判，也不是 v2.20 全量验收**。
- **方法**：在独立副本执行 `npm ci` 与包内 scripts；另将 batch02 所用 QA 脚本原样用于本副本（`qa-scripts/verify-batch03-defs.ts`，未改产品代码）。下列结果均为本地 Mock / 静态检查，**不是浏览器页面实测，也不是真实接口联调通过**。前端自报 110/59 **不得**代替本轮退出码。
- 验收时间：2026-11-19 04:01–04:03 PT。未联络其他 agent，未建 Page，未改用例文件。

---

## 1. 包校验

| 项 | 声明 | 本轮实测 | 结果 |
| --- | --- | --- | --- |
| zip 大小 / sha256 | 251272 / `c4e8a95e…ebc8735b` | 251272 / `c4e8a95e1ebdf3a78f518cc848e2bf3062e220362c30f4e8e5376c57ebc8735b` | 一致 |
| manifest 正文 7443 字节 sha256 | `121c9f93…eec8b332` | 去掉文末自述段后复算同值 | 正文声明一致 |
| manifest 整文件 sha256 | 未作为整文件交付哈希写出 | `ff52d381c9dce943982194430ed5baa050fa974ad12afd689ea4a8f261290a30`（7573 字节） | 已记录 |
| 规则快照 195d | `195d269a…584fc8` | 同左 | 一致 |
| api 快照 | `66f5d9b0…ca92` | 同左 | 一致 |
| 解压文件数 | 103 | 103 | 一致 |

---

## 2. 实测命令与结果

工作目录：`/workspace/dayi-qa/frontend-review/qa-site-frontend-retest-batch03-20261119/qa-site-frontend`。日志：同级 `logs-qa-review/`。先 `npm ci`（04:02:21–04:02:28 PT，exit 0，6.595s，added 516 packages），再逐项执行。**全部为对本包的当场复跑，不用 batch02 日志、不用前端自报代替。**

| 命令 | 开始（PT） | 退出码 | 耗时 | 结果摘要 |
| --- | --- | ---: | ---: | --- |
| `npm run check:markdown` | 04:02:35 | **0** | 1.743s | 共用样例 **127/127**；hasExternalImages 123/123、插图片段 9/9 |
| `npm run check:katex` | 04:02:37 | **0** | 1.083s | 直接渲染 5/5，MarkdownViewer 管线 10/10 |
| `npm run check:moderation` | 04:02:38 | **0** | 0.725s | **125/125** |
| `npm run check:rule15` | 04:02:39 | **0** | 0.716s | **110/110**（相对 batch02 的 106/106，本包增补隐藏老师混提交 409 与可见老师混 title+status 403 等） |
| `npm run check:notify-search` | 04:02:40 | **0** | 0.710s | **59/59**（相对 batch02 的 57/57，本包增补匿名作者采纳后学生 list/markRead actor 打码） |
| `npm run check`（上述五项串联） | 04:02:40 | **0** | 5.020s | 与分项相同：127/127、katex 通过、125/125、110/110、59/59 |
| `npm run lint` | 04:02:45 | **0** | 4.353s | 无输出即成功。`npx eslint -f json`：**91 个文件，0 error，0 warning** |
| `npm ls katex --all` | 04:02:54 | **0** | 0.421s | 仅 `katex@0.19.1`（rehype-katex、micromark-extension-math 均为 deduped） |
| `npm run build` | 04:02:54 | **0** | 8.106s | Next.js 16.4.6（Turbopack），`Compiled successfully in 3.3s`。路由仍无 `/admin/search` |
| QA 专用 `node --import ./scripts/markdown-check-register.mjs ../qa-scripts/verify-batch03-defs.ts` | 04:03:03 | **0** | 0.660s | **20/20** 通过（同一套断言在 batch02 副本为 18/20、exit 1） |

自报 110/59 与本轮分项条数相符，但通过结论以本表退出码为准。

---

## 3. 增量焦点

### 3.1 隐藏混请求优先 409（对应 batch02 的 DEF-010）

源码：副本 `handlers.ts` `updateQuestion` 约第 1844–1849 行，已将「`hasStatus && q.status === hidden` → 409」移到「非作者改标题/正文 → 403」之前。整单不写入。

本轮 QA 脚本（原在 batch02 失败的两项）现为：

- 隐藏期间作者混 body+status → 409 INVALID_STATE：**PASS**
- 隐藏期间老师混 body+status → 409 INVALID_STATE（不得先 403）：**PASS**
- 隐藏期间老师混 title+status → 409 INVALID_STATE（不得先 403）：**PASS**
- 混提交后仍 hidden，正文/标题/editedAt 不变：**PASS**
- 其他学生混提交 → 404：**PASS**

依据仍是冻结 15.9 与 api.md §6.3（「该限制也适用于混入正文等字段的请求」）。15.10 只是再确认，不是本修复的唯一依据。

**批次边界**：这只说明 **batch03 包** 该路径已修好。DEF-010 作为 **batch02 包** 的缺陷仍为 Open，不在本报告中改为对 batch02 Verified，也不回写 batch02 报告。

### 3.2 DEF-009 匿名 actor list/markRead

batch02 实现已打码，但包内测试未覆盖「匿名作者采纳 → 学生通知」精确路径（当时由独立 QA 脚本与补充证据补测通过）。本包 `check:notify-search` 已增补该路径，本轮 59/59 通过。同一 QA 脚本 6/6 仍通过。这是包内回归补齐，不是新发现的产品缺陷修复。

DEF-006–008 在本包 QA 脚本上仍全部通过，属回归，不是本批新修。

---

## 4. 未补缺口与范围（与 batch02 相同，本批未改）

页面与 API 文件 hash 相对 batch02 未变。因此：

- 学生「退出课程」按钮仍未做（`leaveCourse` API 在）；不阻塞有限联调，属 MVP 课程前台缺口。
- `DELETE /comments/:id` 仍未做；不阻塞有限联调，属 MVP 治理缺口。
- 管理后台搜索 UI / `/admin/search` 仍未做；不阻塞前台搜索有限联调。
- `DELETE /notifications/:id` 仍未做；仍阻塞完整通知 MVP（规则第 9 节、api.md §12），不阻塞五类生成/已读/打码这一层。
- 搜索 31 次循环断言仍未做；Mock 仍实现 30 次上限，属测试覆盖缺口。

真实前端 × 后端 711 有限联调仍未开始。本报告不能放行前端全量，也不能声称整体上线。不得把本包 110/59 或 QA 20/20 写成 v2.20 / 15.10 全量验收。

---

## 5. 结论

- zip hash 通过；manifest 正文声明 hash 通过，整文件 hash 已另记。
- 本副本 check / lint / build 退出码 0；rule15 **110/110**，notify-search **59/59**（本轮实测，非仅自报）。
- 增量目标达成：隐藏期间老师混 title/body+status 现为 409 且无写入；DEF-009 list/markRead 包内断言已补且本轮通过。
- **不覆盖 batch02**：DEF-010 对 batch02 包仍 Open。其他自报缺口本批未补。真实联调未开始。
