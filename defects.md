# 缺陷表

来源：测试与抽查记录。不改前后端代码，只登记问题。更新于 2026-11-19 05:12 PT（America/Los_Angeles）。

---

## DEF-001 前端把两条 react-hooks 规则降成 warning

- **状态**：Verified（2026-11-11 17:11 PT，America/Los_Angeles）
- **优先级**：原为发布前必须修复
- **模块**：前端（qa-site-frontend）
- **规则名**：`react-hooks/set-state-in-effect`、`react-hooks/refs`
- **验证**：
  - 将 `/workspace/qa-site-frontend` 复制到 `/workspace/dayi-qa/frontend-review/qa-site-frontend-retest-20261111/` 后 `npm ci`（未在原目录安装或改代码）。
  - 配置：`eslint.config.mjs` 已去掉将上述两条规则降为 `"warn"` 的覆盖；未再显式写出这两条，沿用 eslint-plugin-react-hooks 推荐预设，默认严重级别均为 `Error`。
  - `useDraftAutosave.ts` 已重构（渲染期按条件 setState 读草稿，ref 只在 effect 中同步），文件中无 `eslint-disable`。源码里其余 `eslint-disable` 均不属于这两条规则（如 `@next/next/no-img-element`、`react-hooks/exhaustive-deps`、`@typescript-eslint/no-unused-vars`）。
  - 命令：`cd /workspace/dayi-qa/frontend-review/qa-site-frontend-retest-20261111 && npm run lint`（另用 `npx eslint -f json` 计数），2026-11-11 17:11 PT，exit 0，**0 error、0 warning**（89 个文件）。

---

## DEF-002 api.md §5.2 仍写「代码、公式内豁免」，与已回写的第 11 条矛盾

- **状态**：Verified（2026-11-11 17:20 PT，America/Los_Angeles）
- **验证**：只读复核 api.md §5.2（现约第 609 行），已改为「第 6.5 节；只有代码豁免，公式内同样校验」，不再有「公式内豁免」的说法，与 §6.5、错误表和规则第 11、14 条一致。
- **优先级**：文档一致性（P1）
- **模块**：后端文档 `/workspace/dayi-qa/backend/docs/api.md`
- **说明**：标题与 changelog、§6.5、错误表 EXTERNAL_IMAGE_NOT_ALLOWED 均已改为「公式同样校验、只有代码豁免」，但 §5.2（约第 607 行）仍写「第 6.5 节；代码、公式内豁免」，同时又写「公式内同样校验」。规则第 14 条已进一步写明公式内优先于代码豁免，此残留更需清理。
- **复现步骤**：打开 api.md，对照 §5.2 与 §6.5 / 错误表 EXTERNAL_IMAGE_NOT_ALLOWED。
- **修复建议**：删掉 §5.2 中「公式内豁免」的过时表述，与 §6.5 及规则第 11、14 条对齐。
- **备注**：产品经理已转后端。

---

## DEF-003 未定义的引用式图片在实现与共用样例中仍被放行

- **状态**：Verified（2026-11-11 17:15 PT，America/Los_Angeles）
- **优先级**：原为 P0
- **模块**：前后端共用样例与前后端校验
- **验证**（只读，未改前后端代码或共用样例）：
  - 共用样例 `/workspace/dayi-qa/shared/markdown-image-cases.json` 现为 **127** 条（前端自报 126，不准确）；`image-reference-undefined`（`![a][nope]`）的 `expectReject` 已改为 `true`。上轮缺样例（未定义折叠式/快捷式、折叠式与快捷式定义为 attachment://、公式内折叠式、公式内快捷式有定义、公式内完整式定义为 attachment://、`$\texttt{![](http://x)}$`）均已补入，期望均为拒绝（不在公式内的代码对照组为放行）。
  - 前端：`cd /workspace/dayi-qa/frontend-review/qa-site-frontend-retest-20261111 && npm run check`，2026-11-11 约 17:11–17:12 PT，exit 0；`check:markdown` 读取上述共用文件，**127/127 通过**。另用前端 `hasExternalImages` 与 `MarkdownViewer` 实测 SEC-IMG-028 / 030 共 18 种组合 + 不在公式内的代码对照 + `$\texttt{![](http://x)}$`，24/24 通过（应拒绝的均 reject=true，对照组 reject=false，渲染均无 `<img>`），时间 17:12:45–17:12:47 PT。
  - 后端：`cd /workspace/dayi-qa/backend && npm test`。因改动过程中两次中途失败（17:11:53 PT 编译失败；17:13:16 PT 剩 1 条 details.reason 断言失败），在源文件稳定后于 **17:14:38–17:15:28 PT** 复跑，exit 0，**9 suites、528 passed**，用时 46.961 s。`test/markdown-shared-cases.e2e-spec.ts` 读取同一份 `/workspace/dayi-qa/shared/markdown-image-cases.json` 并通过。

---

## DEF-004 课程描述表单未按 reason 选择提示文案，引用式修改提示被短路

- **状态**：Verified（2026-11-11 17:23 PT，America/Los_Angeles）
- **优先级**：原为 P1
- **模块**：前端（qa-site-frontend）
- **说明**：规则 v1.0.7 第 14 条要求客户端按 `error.details[0].reason` 选择提示文案，不要解析 message；引用式被拒时，提示须告诉用户把 `!` 换成全角「！」、在 `!` 和 `[` 之间加空格，或写成 `\!`。原问题是课程描述相关表单未按 reason 选文案、引用式修改提示被短路。
- **验证**（只读，未改前端原目录、后端或共用样例）：
  - 将 `/workspace/qa-site-frontend.zip`（2026-11-11 17:21 PT）解压到 `/workspace/dayi-qa/frontend-review/qa-site-frontend-retest-def004-20261111/` 后 `npm ci`（未在 `/workspace/qa-site-frontend` 原目录安装或改代码）。
  - 代码核对：`courseFieldClientErrors` 已改调 `rejectExternalImages`，引用式返回 `IMAGE_REFERENCE_HINT`。`firstFieldError` 在 `code === EXTERNAL_IMAGE_NOT_ALLOWED` 时直接 `externalImageMessage(imageRejectReason(err))`；`fieldErrors` 对该错误码按该项 reason 选文案，不再写入 `details[].message`。TeacherPage 新建课程、AdminPages 开课与编辑课程均走上述函数。全局检索 `firstFieldError` / `fieldErrors` / `details`：其余使用处为改密等非外链图片错误（仍用 message，合理），或 mock 构造校验错误。提问 / 回答 / 追问页（AskPage、EditQuestionPage、QuestionDetailPage、CommentThread）仍为提交前 `rejectExternalImages`、失败时 `errorMessage(err)`，未回退。
  - 命令与时间（均为 America/Los_Angeles）：
    - `cd /workspace/dayi-qa/frontend-review/qa-site-frontend-retest-def004-20261111 && npm run lint`，17:23:06–17:23:10 PT，exit 0，用时 3.940 s；另用 `npx eslint -f json` 计数，**0 error、0 warning**（89 个文件）。
    - `npm run check`，17:23:10–17:23:14 PT，exit 0，用时 3.843 s；`check:markdown` 读取 `/workspace/dayi-qa/shared/markdown-image-cases.json`（与仓库副本 fixtures 内容一致），**127/127 通过**；脚本内新增的 9 条 reason 文案断言均 PASS。
    - `npm run build`，17:23:14–17:23:23 PT，exit 0，用时 8.851 s（Next.js 16.4.6 编译成功）。
  - 实测（17:23:31 PT，用副本内 `courseFieldClientErrors` / `firstFieldError` / `fieldErrors` / `errorMessage` / `rejectExternalImages`）：对「这很好![不是图片] (https://example.com/a.png)」取课程描述客户端错误，文案等于 `IMAGE_REFERENCE_HINT`，含全角「！」、加空格、`\!`；加空格 `! [`、全角「！」与 `\!` 对照均放行。模拟服务端 400（`message` 与 `details[0].message` 均为干扰文字 `INTERFERING_MESSAGE_DO_NOT_SHOW`）：`IMAGE_REFERENCE` → 修改提示，`EXTERNAL_URL` / `DATA_URI` / `HTML_TAG` → `IMAGE_UPLOAD_HINT`，无 reason → 通用 `EXTERNAL_IMAGE_NOT_ALLOWED`；`errorMessage`、`firstFieldError`、`fieldErrors` 三路均按 reason 选文案，均未出现干扰文字。提问侧同样路径未回退。

---


## DEF-005 api.md 仍有与规则第 15 条未对齐的残留

- **状态**：Verified（2026-11-19 03:28 PT，America/Los_Angeles）
- **优先级**：文档一致性（P1）
- **模块**：后端文档（`backend/docs/api.md`）
- **说明**：前端指出 api.md 有 4 处与规则第 15 条不一致（错误码、草稿课程、关闭问题下的追问、关闭后采纳的状态）。对照规则原文与 2026-11-11 查核时的现行 api.md，这四处主述已在错误表 / §7 / §8 / §10 等回写。当时仍有下列残留，故新开本条，不把已回写项再拆成独立缺陷。原残留（查核时 api.md mtime 2026-11-11 17:41:24 PT）：
  1. **§6.2 提问接口未写草稿错误码**（约第 811 行）：`POST /courses/:courseId/questions` 只写「课程 `active`」，未写草稿课程返回 `409 INVALID_STATE`。
  2. **§7.2 隐藏/软删已采纳回答**（约第 919 行）：仍写问题状态「由 `answered` 回到 `open`」，未写问题为 `closed` 时应保持 `closed`。
- **验证**（只读复核文档，未改前后端代码或共用样例）：
  - 文件：`/workspace/dayi-qa/backend/docs/api.md`，查核时 mtime 2026-11-19 03:25:28 PT（America/Los_Angeles），大小 127774 字节。
  - §6.2 约第 811 行现为：`POST /courses/:courseId/questions` 权限「成员或任课老师，课程 `active`。课程为草稿（`draft`）时返回 `409 INVALID_STATE`（规则第 15 条第 3 款；DEF-005）。」
  - §7.2 约第 919 行现为：隐藏/软删已采纳回答时，系统先自动取消采纳，问题状态由 `answered` 回到 `open`；「若当前为 `closed` 则保持 `closed`，不得改回 `open`（规则第 15 条第 5 款；DEF-005）」。
  - 两项残留均已按修复建议回写，与规则第 15 条第 3、5 款一致。本条为文档缺陷，本次只核文档，不跑实现测试。
- **对应用例**：QST-039、ACCEPT-019（见 test-cases-v2.18.md，v2.17 原件保留）。

---

## DEF-006 03:36 前端固定包 Mock 创建追问不生成 new_comment 通知

- **状态**：Verified（2026-11-19 03:58 PT，America/Los_Angeles；在 batch02 包上修复并复测）
- **优先级**：P0（规则第 9 节 MVP P0「被追问」；NTF-020 五类须落地）
- **模块**：前端 Mock（固定验收包 03:36 PT，独立副本 `frontend-review/qa-site-frontend-retest-rule158-zip-20261119-0336`；不改前端原件）
- **说明**：规则第 9 节列出 MVP P0 五类通知含「被追问」，并写明追问接收人（回答下追问通知该回答作者；问题下追问通知全部回答者；追问人不是提问者时同时通知提问者）。本包 `src/mocks/handlers.ts` 的 `mockComments.create`（约第 957–988 行）只写入评论并 `return ok(...)`，全文无 `new_comment` 字符串，不调用 `pushNotification`。本包通知不能判全量通过。
- **证据**：只读核证上述副本与 zip（240970 字节，mtime 2026-11-19 03:36:30 PT，sha256 1349bbc1077a64d0c232f084e8b8762001624b38e9852e5566f5f8a6cf382f11）。未改代码，未复跑 `check:rule15`。
- **对应用例**：NTF-020（见 test-cases-v2.19.md）。
- **batch02 复测（2026-11-19 03:54–03:58 PT）**：对象为 `/workspace/qa-site-frontend-20261119-batch02.zip`（sha256 `11aa607a852170ac2498cc88c1d7fad4586076b409c461db7452e1e036479519`），独立副本 `frontend-review/qa-site-frontend-retest-batch02-20261119/`。判定用 a048 规则 + 本批 api 快照，不用 15.10 重判。`npm run check:notify-search` 退出码 0（57/57）。QA 专用脚本 `qa-scripts/verify-batch02-defs.ts`（未改产品代码）中 DEF-006 相关断言通过。详见 `/workspace/dayi-qa/frontend-review-batch02-20261119.md`。原 03:36 过程包仍有该缺陷，但不再称作 batch02。

---

## DEF-007 03:36 前端固定包 Mock 老师移除学生时不写入 member_removed 通知

- **状态**：Verified（2026-11-19 03:58 PT，America/Los_Angeles；在 batch02 包上修复并复测）
- **优先级**：P0（规则第 9 节 MVP P0「被移出课程」）
- **模块**：前端 Mock（同上 03:36 固定验收包独立副本；不改前端原件）
- **说明**：规则第 9 节写明：被老师移除时须向该学生发送一条「你已被移出课程」通知（仅通用文案，不含课程内标题或摘录，不可点击）；学生主动退出不发送该通知，但旧通知仍须打码且不可点击。本包 `members.remove`（约第 1414–1421 行）只设置 `removalKind` 为 `left` 或 `removed` 后返回，不调用 `pushNotification`。`serializeNotification`（约第 1066–1071 行）虽能把已存在的 `member_removed` 打成不可点击占位，但写入路径缺失，接收人读不到该类新通知。主动退出不发新通知的口径本身与规则一致，缺陷在「被老师移除」未发。
- **证据**：同上只读副本。全文 `member_removed` 仅出现在序列化分支。
- **对应用例**：NTF-020。
- **batch02 复测（2026-11-19 03:58 PT）**：同上包与副本。`check:notify-search` 57/57；QA 脚本 DEF-007 三项通过（主动退出不写、老师移除写 1 条、通用文案不可点击无标题）。详见独立报告。原 03:36 过程包仍有该缺陷，不再称作 batch02。

---

## DEF-008 03:36 前端固定包缺少 DELETE /answers/:id，软删已采纳回答无法自动取消采纳

- **状态**：Verified（2026-11-19 03:58 PT，America/Los_Angeles；在 batch02 包上修复并复测）
- **优先级**：P0（规则：对已采纳回答执行隐藏或软删须自动取消采纳，并按结果补发取消/更改采纳通知）
- **模块**：前端 API 与 Mock（同上 03:36 固定验收包独立副本；不改前端原件）
- **说明**：`src/lib/api/answers.ts` 仅有 list / create / vote / hide|unhide / restore，无软删（`DELETE /answers/:id`，COURSE-046 与规则路径）。Mock 亦无 `softDeleteAnswer` / `deleteAnswer`。因此「软删已采纳回答 → 自动取消采纳并补发 `acceptance_revoked`」在本包无法走通。对比：`mockModeration.hideAnswer`（约第 1550–1564 行）在隐藏已采纳回答时会清采纳并调用 `emitAcceptanceNotifications`，隐藏路径已接上。
- **证据**：同上只读副本；在 `src` 内检索无 `deleteAnswer` / `softDeleteAnswer` / `DELETE /answers`。
- **对应用例**：ACCEPT 相关自动取消采纳、NTF-021；路径见 COURSE-046。
- **batch02 复测（2026-11-19 03:58 PT）**：同上包与副本。`deleteAnswer` / `mockAnswers.remove` 已接通。QA 脚本 4/4 通过：作者删已采纳为 403 ANSWER_LOCKED；老师软删取消采纳；原作者收到 acceptance_revoked 且 entityId 为该回答；回答带 deletedAt。详见独立报告。原 03:36 过程包仍有该缺陷，不再称作 batch02。

---

## DEF-009 03:36 前端固定包通知接口未打码匿名提问操作者的真实身份

- **状态**：Verified（2026-11-19 03:58 PT，America/Los_Angeles；在 batch02 包上实现已修复，精确路径由独立 QA 脚本补测）
- **优先级**：P0-权限（规则第 10 节：学生可达的任何接口含通知都不得返回匿名提问的作者 ID 或姓名；学生侧来源一律为「匿名同学」。该节为 P1 功能，但权限约束已写入原文）
- **模块**：前端 Mock（同上 03:36 固定验收包独立副本；不改前端原件）
- **说明**：`pushNotification`（约第 1010 行）与 `mockAnswers.create` 写 `new_answer` 时，`actor` 均为 `toSummary(user)`（默认 `isAnonymous=false`）。`serializeNotification` 只改 payload / clickable，原样展开 `actor`。当匿名提问的作者作为操作者（例如采纳）时，学生接收人经列表/已读接口仍可拿到真实 `id` / `displayName`。UI 的 `authorLabel`（`src/lib/utils.ts` 约第 191–192 行）仅在 `isAnonymous` 为真时显示「匿名同学」，通知页未再做一层打码，且即便 UI 不展示，接口本身已违反「不得返回」。
- **证据**：同上只读副本。
- **对应用例**：ANON 通知相关、NTF 读取。
- **batch02 复测（2026-11-19 03:58 PT）**：实现已增加 serializeActor，list / markRead 均走序列化。包内 check:notify-search 主要覆盖详情/搜索不泄露，未覆盖「匿名作者作为采纳操作者 → 学生通知」精确路径。独立 QA 脚本对该路径 6/6 通过（list/markRead actor 为 isAnonymous 且 id/displayName 为 null，JSON 不含真实 id/姓名/邮箱）。前端补充证据 `/workspace/qa-site-frontend-20261119-batch02-review-evidence.md`（sha256 94c2a2a55a876a91a56def6a63851b6dc377d1d4bae7d802a152a19c618db8d7）同类隔离结果为通过。本条在 batch02 包上改为 Verified。不是浏览器页面实测。原 03:36 过程包仍有该缺陷，不再称作 batch02。

---

## DEF-010 隐藏期间老师混提交 status 与标题或正文返回 403，而非 409

- **状态**：Verified 于 batch03（2026-11-19 04:03 PT，America/Los_Angeles）；batch02 保留已知缺陷，不得作为当前交付使用。原发现记录与旧报告保留，以下历史 Open 措辞仅描述当时 batch02 状态。
- **优先级**：P0（规则第 15.9 条；隐藏期间含 status 的关闭/重开）
- **模块**：前端 Mock（batch02 固定包 `qa-site-frontend-20261119-batch02.zip`，sha256 `11aa607a852170ac2498cc88c1d7fad4586076b409c461db7452e1e036479519`；独立副本 `frontend-review/qa-site-frontend-retest-batch02-20261119`；不改产品原件）
- **说明**：问题隐藏期间，非作者的本课老师在同一 `PATCH /questions/:id` 中混提交 `status` 与 `body` 或 `title` 时，Mock 返回 403 FORBIDDEN（「老师不能改写学生正文」），而不是 409 INVALID_STATE。数据未写入（无副作用），但错误码不符合冻结规则。根因：`updateQuestion` 将「有正文/标题且非作者 → 403」写在「隐藏且含 status → 409」之前（handlers.ts 约第 1845–1856 行）。作者混提交仍为 409；其他学生 404。
- **规则依据（batch02 文档快照，不用第 15.10 条作主键）**：
  - 规则第 15.9 条（a048，约第 64 行）：隐藏期间不允许 PATCH status 关闭或重开，作者及本课老师返回 `409 INVALID_STATE`，其他人仍 404。「此限制只针对 status」并不把「含 status 的混合请求」改成按改正文处理。
  - 本批 api.md §6.3（约第 845 行）：「该限制也适用于混入正文等字段的请求，整单不写入」；并写明老师 403 适用于「非隐藏问题」的混合请求。
- **证据**：本轮 QA 脚本 18/20、退出码 1；失败两项实际均为 403 FORBIDDEN。前端补充证据隔离 14 条中 1 失败，与此一致。`npm run check:rule15` 106/106 未覆盖该老师隐藏混合分支，故包内绿不能否定本缺陷。
- **批次边界**：本条针对 batch02 包仍为 Open。后续 batch03 若调整判断顺序，须在 batch03 独立报告中复测，不得用新包通过改写本包结论。
- **对应用例**：QST-044（仅改 status 的隐藏口径，本包老师只改 status 已 409）；混合请求的隐藏分支在 v2.19 未单列。v2.20 QST-045 属 15.10 后续批次，本条不以 15.10 重判 batch02。
- **batch03 增量复测（2026-11-19 04:03 PT，不改变本条对 batch02 的 Open 结论）**：独立副本 `frontend-review/qa-site-frontend-retest-batch03-20261119/`，zip sha256 `c4e8a95e1ebdf3a78f518cc848e2bf3062e220362c30f4e8e5376c57ebc8735b`。同一套 QA 脚本（batch02 上为 18/20、exit 1）在本包为 20/20、exit 0；隐藏期间老师混 body/title+status 现为 409 INVALID_STATE，数据未改。`npm run check:rule15` 本轮 110/110。详见 `/workspace/dayi-qa/frontend-review-batch03-20261119.md`。本条作为 batch02 包缺陷仍为 Open，不得用 batch03 通过覆盖。

---

### 2026-11-19 收尾状态校正

DEF-010 当前为 **Verified 于 batch03**，不是当前交付 Open。batch02 的 18/20（exit 1）失败发现与 batch03 的 20/20（exit 0）修复验证全部保留；batch02 保留已知缺陷/不得使用。以上历史段落及独立报告中的 Open 不代表当前 batch03 状态。DEF-006–009 的具体 Verified 范围保持原记载（batch02 Mock 与对应脚本，非浏览器/真实联调）。

---

## DEF-011 真实模式下登录页仍展示演示账号入口，且 loginAs 可进入 Mock 会话

- **状态**：Open / Pending验证（2026-11-19 05:12 PT，America/Los_Angeles；发现记录 04:34 仍保留。batch04 自动与浏览器第一段已核部分项，真实登录/刷新/退出未验，不得 Verified）
- **优先级**：P0（真实模式验收 / 发布阻塞）
- **模块**：前端 UI / 鉴权（冻结 batch03 包 `qa-site-frontend-20261119-batch03.zip`，sha256 `c4e8a95e1ebdf3a78f518cc848e2bf3062e220362c30f4e8e5376c57ebc8735b`；独立只读副本 `frontend-review/qa-site-frontend-retest-batch03-20261119/qa-site-frontend`。不改产品原件，不重跑有状态联调）
- **说明**：在 `NEXT_PUBLIC_USE_MOCK=false` 的真实后端模式下，登录页仍一律渲染演示账号按钮；点选调用 `loginAs()`。该函数注释写「仅 mock」，实现却**不读取** `USE_MOCK`，直接 `mockAuth.loginAs(userId)` 并把 Mock 会话写入内存（`remember` / `setSession`）。因此真实模式仍保留切到 Mock 会话的入口。邮箱登录等业务路径仍走真实 `fetch`（与本条入口是两条路径，不能互相否定）。
- **最小复现（源码路径，无需改环境）**：打开冻结 batch03 的 `src/components/pages/LoginPage.tsx`（约第 17、58–75 行）与 `src/lib/api/auth.ts` 第 37–41、159–161 行。登录页 `useMemo(() => listDemoAccounts(), [])` 后无条件 `accounts.map` 出按钮，`onClick` 调用 `loginAs(a.id)`；`listDemoAccounts()` 返回 `mockAuth.demoAccounts()`；`loginAs` 无 `if (USE_MOCK)` 即 `mockAuth.loginAs` + `remember`。对照 `login()` / `register()` 均有 `USE_MOCK` 分支。
- **期望**：真实模式下不展示演示账号入口；不能经 UI 或直接调用 `loginAs` / `listDemoAccounts` 切入 Mock 会话；演示模式（`NEXT_PUBLIC_USE_MOCK` 不为 false）下入口与一键切换仍可用。
- **实际**：真实模式构建仍打包并展示演示入口；`loginAs` 在任何环境下都走内存 Mock 会话。
- **证据区分**：
  - **本执行器源码独立核实**（只读，与 zip 内文件字节一致）：`LoginPage.tsx` sha256 `c36b003828c006d11e4e60bcf7218f57c96bd8f8ffc03f5ab4908b0fe3d7e936`；`auth.ts` 如上。未做浏览器点击，不声称已在页面上点选演示账号。
  - **前端核查报告所证**（非本执行器点击）：`/workspace/dayi-local-it-20261119-batch03/evidence/ui-env-audit.md`（sha256 `3bd6efed88e9a3afcc906b2187542fa2e5d22a307290ee5c38cafb9a8e4b06bc`；与 `ui-evidence/ENV-AUDIT.md` 字节相同）。该记录称隔离构建 `.env.local` 为 `NEXT_PUBLIC_USE_MOCK=false`，业务登录/提问等已编译为真实 `fetch`，但 `loginAs` 仍编译为 Mock 实现；并判断「若点选演示账号会进入 Mock 会话」。该目录 `ui-evidence/` **没有登录页或演示登录后会话的截图**，因此「页面上已点选并进入 Mock 会话」没有截图像素证明，以源码路径 + 报告说明为据。
  - **未证实边界**：无证据表明该演示入口已被用来访问真实账号或真实库中的用户数据，**不登记为已证实的真实数据泄露**。报告中的「联调小张」及 UI 新建题 `70faef18-…` 被说明为真实库账号与真实 HTTP 写入，不能用来证明演示入口造成了数据泄露。
- **修复建议**：真实模式下不渲染演示账号按钮，不展示演示密码；`loginAs` / `listDemoAccounts` 在 `USE_MOCK===false` 时不可用（直接调用应拒绝或为空）。启动恢复会话时，真实模式不得沿用此前 Mock 登录留下的内存态。演示模式保持现有一键切换。
- **另批修复的复测清单（先放本条，不写入正式验收用例；未入规则的精确行为不得擅自升格为用例）**：
  1. 真实模式：登录页无演示账号入口，无演示密码文案。
  2. 真实模式：不能切到 Mock 会话——除 UI 入口消失外，还须检查直接调用 `loginAs` / `listDemoAccounts` 的代码路径，以及已有缓存/内存会话（例如此前在演示模式或误点后留下的 Mock 会话）在真实模式下不可继续充当登录态。
  3. 演示模式（`NEXT_PUBLIC_USE_MOCK` 不为 false）：演示入口与 `loginAs` 仍可正常切换角色。
- **对应用例**：暂不新增正式用例。

---

- **batch04 进展（2026-11-19 05:10 PT，状态仍为 Open，不得提前 Verified）：** 本批源码已使真实模式不渲染演示网格；`loginAs` 在真实模式 403 且不改会话；`restoreSession` 先清除 mock 存储。独立副本双模式 check / 带构建+URL 的 auth-mode 均为 exit 0。我方浏览器第一段：13203 登录页无演示入口、13213 演示可登录学生、返回 13203 为访客；**尚未手输合成账号完成登录/刷新/退出**。报告：`/workspace/dayi-qa/frontend-review-batch04-20261119.md`。
- **2026-11-19 05:12 PT：** 浏览器第二段被凭据安全限制阻塞（拒绝读取或代填 `credentials.env`；Vault 无登录、无密码管理器），未登录/刷新/退出真实账号。已向 PM 请在用户聊天安排安全登录协助。不得用脚本/API 绕过或把前端截图当我方点击。状态维持 **Open / Pending验证**，无活动复测。


## DEF-012 真实模式下登录页与页脚硬编码「当前为 mock / 使用 Mock 数据」提示

- **状态**：Open / Pending验证（2026-11-19 05:12 PT，America/Los_Angeles；发现记录 04:34 仍保留。batch04 第一段与自动已见真实页无 Mock 提示，待真实登录段合并，不得 Verified）
- **优先级**：P1（显示 / 文案误导；独立于 DEF-011，不代替演示入口阻塞项）
- **模块**：前端 UI 文案（冻结 batch03，同上，不改原件）
- **说明**：登录说明与全局页脚把「mock 环境 / 使用 Mock 数据」写成死字符串，不读取 `NEXT_PUBLIC_USE_MOCK` / `USE_MOCK`。真实模式页面仍提示当前为 Mock，易误导验收与用户，但与业务请求是否走真实 API 不是同一事实。
- **最小复现**：`src/components/pages/LoginPage.tsx` 约第 39–40 行硬编码「当前为 mock 环境：可直接点选下方演示账号切换角色。」；同文件约第 152–153 行硬编码「演示密码：学生 student123 …」。`src/app/layout.tsx` 约第 25 行硬编码「当前使用 Mock 数据」。两文件均无 `USE_MOCK`。
- **期望**：文案随真实/演示模式变化；真实模式不宣称当前为 Mock 或使用 Mock 数据。
- **实际**：真实模式隔离构建下，页脚与登录说明仍为上述 Mock 文案。
- **证据区分**：
  - **截图所证**（本执行器只读查看，未点击）：`/workspace/dayi-local-it-20261119-batch03/ui-evidence/02-list-search-result.png`（sha256 `984720c6602655643f07fb13d41fad71e807990403bdfa9d547c7be2d25e18da`，mtime 2026-11-19 04:28 PT）。画面为已登录「联调小张 / 学生」的问题列表，搜索「UI验收20261119 桌面问答」，页脚可见「师生答疑网站前端 v0.3.2 · 当前使用 Mock 数据」。截图无浏览器地址栏。`01-existing-question.png` 页脚为同一句。登录页「当前为 mock 环境」**无对应截图**，该句仅由源码与核查报告证明。
  - **本执行器源码独立核实**：`layout.tsx` sha256 `606b189672abcc8185feddf80845c854e1bb2cbbba822d6c4db89cdd172ad830`；`LoginPage.tsx` 同上。核查报告 `ui-env-audit.md` 与此一致，并说明现役页面 HTML 含页脚原文；报告写明该次核查未在浏览器里复做点击验收。
- **修复建议**：页脚与登录说明按 `USE_MOCK` 显示或不显示 Mock 提示；真实模式使用与环境相符的文案。演示密码仅在演示模式展示。
- **对应用例**：暂不新增正式用例。

---

- **batch04 进展（2026-11-19 05:10 PT，保持 Open）**：页脚/登录提示改为随 `USE_MOCK` 条件输出；真实 GET `/login` 与 05 截图页脚为「师生答疑网站前端 v0.3.3」、无「当前使用 Mock 数据」；Mock 13213 HTML 与截图 10 仍带 Mock 提示。待我方真实登录段合并后复判，不提前 Verified。
- **2026-11-19 05:12 PT：** 浏览器第二段被凭据安全限制阻塞（拒绝读取或代填 `credentials.env`；Vault 无登录、无密码管理器），未登录/刷新/退出真实账号。已向 PM 请在用户聊天安排安全登录协助。不得用脚本/API 绕过或把前端截图当我方点击。状态维持 **Open / Pending验证**，无活动复测。


## DEF-013 页脚版本写 v0.3.2，与冻结包 package.json 的 0.3.3 不一致

- **状态**：Open / Pending验证（2026-11-19 05:12 PT，America/Los_Angeles；发现记录 04:34 仍保留。batch04 第一段与自动已见页脚 v0.3.3，待真实登录段合并，不得 Verified）
- **优先级**：P1（显示 / 版本文案；独立于 DEF-011、DEF-012）
- **模块**：前端 UI 页脚（冻结 batch03，同上，不改原件）
- **说明**：全局页脚写「师生答疑网站前端 v0.3.2」，冻结包 `package.json` 的 `version` 与 description 均为 0.3.3。
- **最小复现**：对比 `src/app/layout.tsx` 第 25 行与 `package.json` 的 `"version": "0.3.3"`。
- **期望**：页脚版本与交付包版本一致。
- **实际**：页脚为 v0.3.2，包版本为 0.3.3。
- **证据区分**：
  - **截图所证**：同上 `02-list-search-result.png`，页脚含「v0.3.2」。
  - **本执行器源码独立核实**：`package.json` sha256 `e57366e3732262ff944fe76a170561a300d9acdb628e400abe84987c1cd165fc`，`version` 为 0.3.3；`layout.tsx` 硬编码 v0.3.2。核查报告 `ui-env-audit.md` 亦记录该不一致。
- **修复建议**：页脚改为与 `package.json` 一致的 0.3.3，或由包版本生成，避免再手写过期号。
- **对应用例**：暂不新增正式用例。



- **batch04 进展（2026-11-19 05:10 PT，保持 Open）**：版本改为 `runtime-config.ts` 读取 `package.json`（仍 0.3.3）。真实/Mock 页脚均为 v0.3.3（自动 GET + 截图）。待与 DEF-011/012 一并在浏览器登录段后合并，不提前 Verified。
- **2026-11-19 05:12 PT：** 浏览器第二段被凭据安全限制阻塞（拒绝读取或代填 `credentials.env`；Vault 无登录、无密码管理器），未登录/刷新/退出真实账号。已向 PM 请在用户聊天安排安全登录协助。不得用脚本/API 绕过或把前端截图当我方点击。状态维持 **Open / Pending验证**，无活动复测。


## DEF-014 通知列表「全部已读」后导航铃铛徽标不随之清零

- **状态**：Open（2026-11-19 04:43 PT，America/Los_Angeles）
- **优先级**：P1（已读状态与导航未读数不同步；不替代 DEF-011 发布阻塞）
- **模块**：前端 UI 通知（冻结 batch03，独立只读副本 `frontend-review/qa-site-frontend-retest-batch03-20261119/qa-site-frontend`。不改产品原件，不跑有状态联调，本执行器未操作浏览器）
- **说明**：个人中心通知列表的「全部已读」只更新该页列表的本地 `readAt`，不更新导航栏 `NotificationBell` 的 `unread`。铃铛仅在 `user` 或弹窗 `open` 变化时重新拉取；弹窗内「全部已读」才会本地 `setUnread(0)`。规则第 9 节原文为「支持未读 / 已读」，未另写「徽标必须立即刷新」的验收条款；本条按实现不一致登记，不捏造新条款。
- **最小复现**：在桌面已登录学生「个人中心 → 通知」点击列表「全部已读」，观察导航铃铛数字是否仍为原未读数；再打开铃铛弹窗并点击弹窗「全部已读」，观察徽标是否消失。源码路径：`MePage.tsx` 中 `MyNotifications`（约第 141–144 行）调用 `markAllNotificationsRead()` 后只 `setItems`；`NotificationBell.tsx` 第 25–39 行 `useEffect` 依赖 `[user, open]`，第 73–76 行弹窗路径才 `setUnread(0)`。
- **期望**：列表「全部已读」成功后，导航未读徽标与列表已读状态一致（未读数为 0 时徽标消失）。
- **实际**：
  - **前端所述**（目录内无独立 phase2 文字报告，下同）：列表全部已读后导航徽标仍为 4，弹窗全部已读后才消失。
  - **截图可证的终态**（不能单独把未拍摄的点击序列当作已证明）：`ui-evidence/phase2-07-student-notification-list.png`（1920×1072，mtime 04:33:18 PT，sha256 `23e6cba4b5d6c29318e53878adbf9727d652afefced1a9e4b4cea41401a9e959`）为通知列表页，可见「全部已读」，导航铃铛徽标为 **4**；前一张 `phase2-06-student-notification-popup.png`（sha256 `9ab0877d7a850b292f5eaa35a4cccbd9426c875c39b93babf919cabc304022e7`）弹窗打开时徽标为 **5**。`phase2-09-notifications-all-read.png`（mtime 04:34:37 PT，sha256 `2388964a6bde7bd213753f9c694bb1842fe66129a670e2fd72025eac513992e1`）同页弹出通知窗，导航铃铛**无数字徽标**。07 本身不能独立证明「已点击列表全部已读」。
  - **本执行器源码独立核实**：`NotificationBell.tsx` sha256 `81d8aa449785720ebb141442c4e6cd58668d768311a874395b42b80702da9599`；`MePage.tsx` sha256 `74a5b47bef3c24b7d0eed95db9db795c84fd3f884ac4c4942a6e167403ccac8a`。列表路径缺少对铃铛状态的同步，与「列表全部已读后徽标仍保留」相符。打开弹窗理论上会因 `open` 变化重新拉取；「必须再点弹窗全部已读才消失」仅有前端陈述 + 09 终态（弹窗已打开且无徽标），打开瞬间徽标是否仍为 4 没有单独截图。
- **范围**：冻结 batch03 桌面 UI（证据为 1920×1072 截图 + 源码）。不推广到未取证的视口，不倒写 HTTP 68/68。
- **修复建议**：列表（及单条已读）成功后同步刷新导航未读数，例如共享未读状态、发出刷新事件，或在 `markAllNotificationsRead` 成功后让 `NotificationBell` 重新请求 `unread-count` / `listNotifications`，不要只改列表本地 `items`。
- **对应用例**：暂不新增正式用例；复测时核对列表全部已读后徽标是否立即为 0，且无需再点弹窗「全部已读」。

---

- **batch04：** 本包声明不修。`MePage.tsx` / `NotificationBell.tsx` 与冻结 batch03 副本字节相同，**保持 Open**。

## DEF-015 Chrome 设备模拟 CSS 390×844 下通知弹窗左侧被裁切

- **状态**：Open（2026-11-19 04:43 PT，America/Los_Angeles）
- **优先级**：P1（布局 / 可读性。规则将「响应式 Web」列为 P0、须在常见手机宽度下验收，见 `prd-rules-v1.0.md` 约第 139、173、188 行；本条证据仅限 Chrome 设备模拟 CSS 390×844，**不是真机、不是已完成的手机浏览器正式验收**，不声称所有移动设备失败。）
- **模块**：前端 UI 通知弹窗（冻结 batch03，同上约束）
- **说明**：窄视口下铃铛下拉以按钮为定位原点、`absolute right-0`，宽度为 `min(22rem, calc(100vw-2rem))`。铃铛左侧并非视口左缘（右侧还有头像/菜单），面板宽度接近视口，导致左端超出并被裁切，标题左半不可读。
- **最小复现**：在 Chrome DevTools 设备模式设 Dimensions 为 Responsive 390×844，打开通知铃铛弹窗，观察左侧标题是否被裁切。源码：`NotificationBell.tsx` 第 67 行。
- **期望**：在该 CSS 宽度下通知弹窗完整落在视口内，类型、标题/摘要可读，不被左裁切。
- **实际**：
  - **截图可证**：`phase2-mobile-06-notification-popup-clipping-390x844.png`（390×844，mtime 04:38:25 PT，sha256 `06c8d6950952d2fa2b381e547712532ee9be2443ac3fc67cd6ea75a7576de0a2`）弹窗左侧裁去「采纳已取消 / 回答被采纳」等类型文案及标题左部，可见残片如「51119 桌面问答」。`phase2-mobile-00-devtools-390x844.webp`（整窗 1920×1200，sha256 `f75001f80c8fc7dc4eb9782a087fd0ca882c10e09908d47e7c5ff4886598491b`）可同时看到地址栏 `http://127.0.0.1:13103/me?tab=notifications`、DevTools「Dimensions: Responsive 390 × 844」、以及同样的左裁切。桌面 1920×1072 的 `phase2-06` / `phase2-09` 弹窗完整，本条不扩到桌面。
  - **本执行器源码独立核实**：同上 `NotificationBell.tsx` 第 67 行 `absolute right-0` + `w-[min(22rem,calc(100vw-2rem))]`，可解释该裁切。
- **范围**：Chrome 设备模拟 CSS 390×844 的通知**弹窗**；通知列表页（`phase2-mobile-01`）本身未见同等左裁切。不推广到未取证的真机或其他宽度。
- **修复建议**：按视口定位（例如 `fixed` 并限制 `left`/`right` inset），或将定位上下文改到顶栏全宽容器，使面板宽度不超过「铃铛到视口左缘」的可用空间，避免 `100vw` 相对按钮右对齐。
- **对应用例**：暂不新增正式用例。复测须在相同或真机常见宽度下打开弹窗核对左/右均完整。

---

- **batch04：** 本包声明不修，**保持 Open**。

## DEF-016 390×844 模拟下底部固定导航在详情初始视口遮挡「1 个回答」，滚动后可访问

- **状态**：Open（2026-11-19 04:43 PT，America/Los_Angeles）
- **优先级**：P2（仅初始视口底边遮挡；继续滚动后回答区与编辑器可完整看到，**内容并非不可达**。证据限于 Chrome 设备模拟 CSS 390×844，不声称所有移动设备，不升级为 P0 发布阻塞。）
- **模块**：前端 UI 详情 / 底栏（冻结 batch03，同上约束）
- **说明**：`BottomNav` 在 `md:hidden` 时 `fixed inset-x-0 bottom-0`（约 h-12）。`layout.tsx` 虽给 `main` 与页脚 `pb-24`，只能保证**文档末尾**不被挡住，不能避免长页第一屏底边的内容落在固定底栏之下。
- **最小复现**：Chrome 设备模式 390×844 打开问题详情，不滚动时查看视口底部；再向下滚动到回答与「写下你的回答」。源码：`BottomNav.tsx` 第 33–35 行，`layout.tsx` 第 23–27 行。
- **期望**：常见手机宽度下，详情主结构（含「N 个回答」等分节）不应在首屏被底栏挡住到难以发现；至少保留足够内边距或滚动提示，使关键分节在首屏可辨认。不把「可滚动访问」等同于首屏无遮挡。
- **实际**：
  - **截图可证**：`phase2-mobile-03-detail-top-390x844.png` 与 `phase2-mobile-07-final-detail-390x844.png`（均为 390×844，sha256 `31e9deefea9a9e8f0b6aee0a121614595911c8068b430615a7b6aab27d4cd494` / `2ae1459c02268b68690f795e08fdf84f2a6d18e3e3ec96c4dc110fb0d9535ca7`）首屏底部「1 个回答」被底栏「问题 / 提问 / 通知 / 我的」挡住。`phase2-mobile-04-detail-scroll-390x844.png`（sha256 `d3a0a22e502e237e7770674c88e200279dc200c9cf75bb910c83e52ef18dfdf8`）下滚后标题「1 个回答」可见，回答卡片顶部仍贴在底栏。`phase2-mobile-05-answer-editor-390x844.png`（sha256 `6818684853f3398324ff6c63b2cd0acf0b89d17ac442dd9d45089a3cfab4e80b`）继续滚到文末，「插入图片 / 提交回答」与页脚在底栏之上完整可见。
  - **本执行器源码独立核实**：`BottomNav.tsx` sha256 `7ae1166b0a67591525b3e7afc1a264ee215328f438953d7f4f8fce2d2788d3de`；`layout.tsx` sha256 `606b189672abcc8185feddf80845c854e1bb2cbbba822d6c4db89cdd172ad830`（`main`/`footer` 的 `pb-24` + 固定底栏）。
- **范围**：仅上述 390×844 详情页截图。通知列表（mobile-01）首屏未见同等遮挡；搜索结果（mobile-02）最后一张卡片接近底边，不作单独缺陷。不推广到真机或其他断点。
- **修复建议**：为首屏中部长内容考虑安全区或在分节处预留可视空隙；可检查 `scroll-padding-bottom` / 内容容器底边距是否只加在文档末尾。修复目标是降低首屏遮挡，而不是要求取消固定底栏。
- **对应用例**：暂不新增正式用例。

---

- **batch04：** 本包声明不修。`BottomNav.tsx` 与冻结 batch03 副本字节相同，**保持 Open**。

## 已关闭的观察项

- **宁严勿松规则缺口**：已关闭。依据规则 v1.0.7 第 14 条。对应用例：SEC-IMG-027，见 test-cases-v2.14 起。
- **引用式图片规则未写**：已关闭。依据规则 v1.0.7 第 14 条（现已包括完整式、折叠式、快捷式，无论是否有定义，代码外与公式内一律拒绝）。对应用例：SEC-IMG-028 / 030（v2.15）、SEC-IMG-003 / 029。实现与缺样例已于 2026-11-11 17:15 PT 复测通过，DEF-003 改为 Verified。
- **KaTeX 版本不一致**：已关闭（2026-11-11 17:36 PT）。规则 v1.0.7 第 15 条第 7 款写明：后端不渲染公式，不要求锁定 KaTeX 版本，故后端 lockfile 是否为 0.16.47 不再作为不一致缺陷。最新前端包（`/workspace/qa-site-frontend.zip`，mtime 17:31:29 PT）只读解压至 `frontend-review/qa-site-frontend-retest-katex-20261111`：`package.json` 锁定 `"katex": "0.19.1"` 并有 `"overrides": { "katex": "$katex" }`。`npm ci` 后 `npm ls katex` 仅 `katex@0.19.1`（rehype-katex、micromark-extension-math 均为 deduped）；`npm run check:katex` 通过并报告 rehype-katex 实际使用 0.19.1；`npm run build` 于 17:33:33–17:33:42 PT 完成，exit 0，约 8.989 秒；`.next` 产物含 `0.19.1`、不含 `0.16.47`。`node_modules` 中仅一份运行时 `katex@0.19.1`；`@types/katex@0.16.8` 为类型包，不算第二份运行时。对应用例 FORMULA-004（test-cases-v2.17 起）。不新开缺陷候选。 2026-11-11 17:38–17:39 PT 再次在新只读副本 `frontend-review/qa-site-frontend-retest-rule15-20261111`（来源 `/workspace/qa-site-frontend.zip`，mtime 17:36:01 PT）复核：`npm ls katex` 仍仅 0.19.1（rehype-katex、micromark-extension-math 均为 deduped）；`check:katex` 通过（含 rehype-katex 实际使用 0.19.1）；`npm run build` 17:39:36–17:39:47 PT，exit 0，约 10.400 秒；产物含 0.19.1、不含 0.16.47。后端 `npm ls katex` 为 remark-math → micromark-extension-math → katex@0.16.47，与 api.md §6.5（后端不锁定、该版本仅为传递依赖）及规则第 15 条第 7 款一致，不作为缺陷。
- **种子脚本偶发失败**：已关闭（2026-11-11 17:36 PT）。根因是旧模式共用 `qa_site_test` 并在种子中 DROP SCHEMA，并发或复跑时出现 relation "users" does not exist、第二次 seed 以 exit 1 失败。当前 `test/global-setup.ts` 为每次 `npm test` 创建隔离库 `qa_site_test_run_<pid>_<hex>`，执行 `prisma migrate deploy`，写入 `QA_TEST_RUN_DATABASE_URL`，由 `globalTeardown` 删除（`QA_TEST_KEEP_DB=1` 除外）；属主 pid 已不存在的残留库在下次 setup 时清理。`QA_TEST_SHARED_DB=1` 才回到旧共用库。本轮未改后端代码，只读复跑：2026-11-11 17:32:09–17:34:41 PT 顺序 `npm test` 3 次均 exit 0（9 suites / 528 tests）；17:35:07–17:35:59 PT 两进程并发各 528 passed、exit 0，过程中出现两个独立 `run_*` 库，全部结束后仅余 `qa_site` 与 `qa_site_test`，无 `qa_site_test_run_*` 残留。残留风险：在 teardown 之前被 SIGKILL / 崩溃会留下库，直到下次运行清理；若 pid 在下次运行前被复用，可能跳过对该陈旧库的删除；CREATE DATABASE 与写入环境变量之间有极短窗口。

---

## 仍开放的观察项（已转出或待补样例）

- **错误表 ATTACHMENT_INVALID**（api.md 约第 258 行）未写附件须 complete 或 ready；§6.5 正文已写。用例 SEC-IMG-017 / SEC-IMG-026 已覆盖，并标「待附件模块」。
- **实现缺样例**：上轮清单已在共用样例中补齐（现 127 条），前后端对跑于 2026-11-11 17:15 PT 通过，见已关闭的 DEF-003。
- **隐藏/软删后再采纳的错误码与 acceptance_changed.entityId（规则未落盘，不得当精确标准）**：03:36 前端 Mock 对已隐藏或已软删回答再采纳返回 409 INVALID_STATE（`handlers.ts` 约第 887 行）；api.md §10 候选为 400；规则原文只写此类回答不能处于已采纳，未写错误码。产品经理口头称将统一为 409、不可见先 404，以及 `acceptance_changed.entityId` 为原回答、`answer_accepted` 为新回答，但查核时 `prd-rules-v1.0.md` 仍为 mtime 2026-11-19 03:31:39 PT、sha256 a0486e78c91c2ae7aa71afb37beeb0e2346eb92864c5bf2b70d13cddb579d3b4，尚未写入。后端 03:37:31 PT 快照验收按该快照落盘契约记录为老师可见 400 / 不可见 404（见 `/workspace/dayi-qa/backend-review-20261119.md`），与前端 Mock 409 不一致。任一侧都不得升格为规则标准，须待原文落盘后再写精确断言或改登记缺陷。Mock 改采时 `acceptance_changed.entityId` 已指向原回答，仅作实现观察。
- **03:36 前端固定包搜索未判全量通过**：`searchQuestions` 在 Mock 下复用 `mockQuestions.list`，已做标题/正文大小写不敏感子串、加入或任教课程范围、隐藏/软删默认可见性；未见独立的 GET /search 与 GET /admin/search Mock。管理员全站搜索未覆盖。不把「有关键词过滤」写成搜索全量通过。
- **check:rule15 自报 106/106 未复跑**：脚本含 106 条运行时断言（71 次 `check` + 35 次 `expectErr`）。其中含规则已落盘的 15.8 / 15.9 状态机与隐藏期间 PATCH status，也含规则未写的「只改 status 不写 editedAt」、老师混合请求 403，以及 `entityId` 指向原回答。不得把自报当作规则验收通过。
