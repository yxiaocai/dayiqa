# 答疑站测试进度（更新于 2026-11-19 05:12 PT）

## 当前状态
- 最新用例 `test-cases-v2.21.md`：405 条，P0 380 / P1 25，新增 0、改动 7、删除 0；Blocked 无。SHA256 `9dc80f1f7bc513896703a10652f00d3f73ca5120a082e16b3f580169c2c43d10`。v2.20 原件保留，SHA256 `d393a632b8877854846cb2fae96f0008130c35e51fc31b85895ae9e0153d1106`。
- QST-045 及同类 404 权限断言显式以前置合法参数、接口需要 DTO 时合法且非空 DTO 为条件；非法/空请求可能先 400，不将其误判权限失败，不新增必得错误码。未重跑测试。
- DEF-010 当前 **Verified 于 batch03**；batch02 保留已知缺陷/不得使用。保留 batch02 QA 18/20 exit 1、batch03 QA 20/20 exit 0 与全部旧报告原文。DEF-006–009 保持 batch02 上具体 Verified 范围。
- 最终有限联调基线为 **后端716 + 前端batch03**，不再以711为最终基线。后端报告 `backend-review-716-20261119.md`：归档 hash `157b5f25c12cac09f0537ac59954135fa91c751532d12053042b7b455407ed77`、规则195d、fixture86bf匹配；src70文件与711字节相同，恰改5测试/文档；本次 core66/66、13 suites 716/716、0 skipped，build/tsc通过，隔离库清理。
- 前端batch03已有实测：check/lint/build exit0；rule15 110/110、notify-search 59/59、QA20/20。已可用后端716+前端batch03做限定问答/通知生成已读打码/前台搜索的 **HTTP 联调**（非浏览器 UI，非整体上线）。
- 首次 HTTP 联调 `removed.old-notify-mask` exit 1 已核实为 **QA 断言误报**（规则/api.md 允许「该内容已不可访问」或「你已被移出课程」）。原失败日志未改：68 项 67 PASS / 1 FAIL，HTTP 69，results.json sha256 `c6e40a8bb5fb121acadf361dbffd48a63449dbd93acfc00219c18df02092be21`。全新隔离目录 `/workspace/dayi-qa-it-rerun-mask-20261119/` 恢复同一冻结包，专用 PG 15434（避开 5432 与既有 15433），只改测试脚本后复跑：**exit 0，68/68 PASS，HTTP 69**。修订脚本 sha256 `182ede441ec5a787d0512118cb8015d21805b047efb678a7a42340f2ffd9a5e8`。报告 `/workspace/dayi-qa-it-rerun-mask-20261119/evidence/REPORT.md`。未改产品源码，未做 UI。
- **并行：HTTP 联调结论不变**（新环境修订脚本 68/68、exit 0，不得倒写为 HTTP 失败）。PM 提交的前端 UI 新发现已只读核证并登记：**DEF-011 Open（P0，真实模式验收/发布阻塞）**，真实模式登录页仍有演示账号入口，且 `loginAs` 无条件进入 Mock 会话；**DEF-012 Open（P1，显示）** 登录页/页脚硬编码 Mock 提示；**DEF-013 Open（P1，显示）** 页脚 v0.3.2 与包版本 0.3.3 不一致。证据：`/workspace/dayi-local-it-20261119-batch03/evidence/ui-env-audit.md`（sha256 `3bd6efed88e9a3afcc906b2187542fa2e5d22a307290ee5c38cafb9a8e4b06bc`）及 `ui-evidence/02-list-search-result.png`（页脚「v0.3.2 · 当前使用 Mock 数据」）。登录页演示按钮与「能进入 Mock 会话」由冻结源码独立核实，**无登录页/演示登录截图，本执行器未做浏览器点击**。无证据表明已访问真实账号数据，不登记为已证实泄露。未改冻结包/源码，未重跑有状态联调。另批复测清单见 DEF-011，未写入正式用例。
- **并行：HTTP 联调 68/68、exit 0 结论不变，不得倒写为 HTTP 失败。** 前端冻结 batch03 UI phase2 交证已只读复核，目录 `/workspace/dayi-local-it-20261119-batch03/ui-evidence/`。该目录**无独立 phase2 文字报告**（仅既有 `ENV-AUDIT.md` 与截图；`phase2-mobile-00-devtools-390x844.webp` 可看到 Chrome DevTools Responsive 390×844 与 `http://127.0.0.1:13103/me?tab=notifications`）。本执行器未操作浏览器、未独立点击。已证新缺陷：**DEF-014 Open（P1）** 通知列表「全部已读」不同步导航徽标；**DEF-015 Open（P1）** 390×844 模拟下通知弹窗左侧裁切；**DEF-016 Open（P2）** 详情首屏「1 个回答」被固定底栏遮挡，滚动后可访问。不重复开 DEF-011–013。**UI 仍不全通过**（另有既有 DEF-011 P0 / 012 / 013）。前端所述但未充分证明的项（手输账号、Enter 搜索、通知安全跳题、关闭后作者编辑入口消失、无水平溢出推广到全部页面/设备等）见独立记录，不以终态截图代替动作序列。独立审查记录：`/workspace/dayi-qa/frontend-ui-phase2-review-20261119.md`。
- **前端 batch04 固定包已独立自动验收（05:05–05:10 PT），不等于 UI 全通过。** zip 257023 字节 sha256 `c9400deb11bdbab869516d26a896449db3332e0891f901cba575375ac06cda02` 匹配；manifest 整文件 sha256 `da223591d6297746f5d5c7be96fa2c03bba620a2a2ff2317c0f5b4396358db3f` 匹配。独立副本双模式 check/lint/build 均为 exit 0（markdown 127、moderation 125、rule15 110、notify-search 59、eslint 93 文件 0/0）；带真实构建 + GET `http://127.0.0.1:13203/login` 的 `check:auth-mode` 15/15 exit 0。源码侧 DEF-011–013 修复已落入本包；**状态仍 Open**，待我方浏览器完成真实登录/刷新/退出后再合并，不提前 Verified。我方浏览器第一段：13203 登录页无演示入口、13213 演示可登录「小李」、返回 13203 仍访客（登录页/返回访客图与前端 05、04/09 字节相同；演示登录图 `eb7fc76b…` 为新文件）；尚未真实登录。DEF-014–016 本包未修，保持 Open（NotificationBell/MePage/BottomNav 与 batch03 字节相同）。CSRF/X-Requested-With 未削弱，首次 403 诊断保留；当前预览 13203→13304、PG 16433，Origin 仅 13203；旧 13103/13104/15433/5432 未改。HTTP 68/68 结论不变。报告 `/workspace/dayi-qa/frontend-review-batch04-20261119.md`。
- **batch04 浏览器第二段未验（05:12 PT，只记账，未再测、未读凭据）。** 第一段独立浏览器已通过：真实 13203 无演示按钮/密码提示/Mock 文案、页脚 v0.3.3，Mock 演示可登录，返回 13203 仍访客（demo 跨端隔离）。双模式自动验收仍为通过。第二段因凭据安全限制阻塞：拒绝读取或代填 `credentials.env`，Vault 无登录、无密码管理器，故未登录/刷新/退出真实账号；已向 PM 报告并请其在用户所在聊天安排安全登录协助。不得用脚本/API 绕过浏览器，不得把前端截图当我方点击。**DEF-011–013 维持 Open / Pending验证**，不声称整批通过；**DEF-014–016 仍 Open**。任务等待用户安全登录协助，无活动复测。报告已补记于 `/workspace/dayi-qa/frontend-review-batch04-20261119.md` 第 10 节。
- MVP缺口仍有删通知、退课按钮、删追问、后台搜索UI；搜索31次限流循环断言仍缺。附件归属、教师队列、统计不在本轮范围。
- batch03 manifest **整文件 hash 与交付声明不同，属交付元数据不一致，仍需纠正**。整文件实测 SHA256 `ff52d381c9dce943982194430ed5baa050fa974ad12afd689ea4a8f261290a30`；不得以正文hash冒充整文件匹配。未改最终包或manifest；旧报告原文不改，以本状态校正为准。

## 2026-11-11 暂停

用户要求今天暂停。第 15 条第 8 款 / test-cases-v2.18 补充任务已取消，不保留该用例文件；v2.17 未改。已完成的 A/B/C（KaTeX、规则第 15 条前端 Mock 复测、api.md 四处冲突查核与缺陷登记）已收尾保存。本日不再开新工作。

### 当前进度
- 最新用例为 v2.17，396 条（P0 371，P1 25）。相对 v2.16 新增 QST-039、ANS-032、CMT-025、ACCEPT-018、ACCEPT-019、NTF-020、SRCH-015、FORMULA-004；修改 QST-036、ANS-028、CMT-020、ACCEPT-013、ACCEPT-014、SEC-IMG-017。
- 后端只读复跑（17:32–17:36 PT）：隔离库已落地。顺序 `npm test` 3 次及两进程并发均 exit 0（9 suites / 528 tests）。结束后无 `qa_site_test_run_*` 残留。邀请码重置用例的修复合法（生产限流未放宽）。details 形状与规则第 14 条一致。
- 前端只读复测（副本 `frontend-review/qa-site-frontend-retest-rule15-20261111/`，zip mtime 17:36:01 PT）：
  - KaTeX：锁 0.19.1 且 `overrides: { katex: "$katex" }`。`npm ls katex` 仅 0.19.1 deduped；`check:katex` 通过；`npm run build` 17:39:36–17:39:47 PT，exit 0，约 10.400 秒；产物只含 0.19.1。后端传递依赖 0.16.47 与 api.md §6.5、规则第 15 条第 7 款一致。「KaTeX 版本不一致」观察项维持关闭，不新开缺陷。
  - `npm run lint` 17:39:27–17:39:32 PT，exit 0，约 4.870 秒（0 error / 0 warning）；`npm run check` 17:39:32–17:39:36 PT，exit 0，约 4.213 秒（markdown 127/127，moderation 125/125，**check:rule15 31/31**）。
  - Mock / 组件函数（17:41:42–17:41:43 PT）：`c-algo` 草稿提问 409 INVALID_STATE；`q-007` 回答及问题下/回答下追问 409，仍可采纳/取消别人的回答且保持 closed；自采 409 CANNOT_ACCEPT_OWN_ANSWER，且不解析 message；已软删问题 hide/unhide 404；已软删回答/追问 hide/unhide 200 且 deletedAt 不变；首页草稿课隐藏提问入口，选择器显示「（未发布）」，详情对自己的回答不显示采纳按钮。归档写操作仍 409，未回退。以上仅算前端 Mock 层，接口层仍「随问答模块」待后端。对应用例见 v2.17：ACCEPT-013 / 014 / 018 / 019、QST-036 / 039、ANS-028 / 032、CMT-020 / 025、FORMULA-004 等。
  - api.md 四处冲突（错误码、草稿课程、关闭问题下的追问、关闭后采纳的状态）：查核时现行正文主述已回写。残留登记为 DEF-005（Open）：§6.2 约第 811 行提问未写草稿 409；§7.2 约第 919 行隐藏已采纳仍写回到 open，未写 closed 保持 closed。

### 所有 Open 缺陷与观察项
- **DEF-005（Open）**：api.md 与规则第 15 条仍有两处残留（§6.2 草稿提问错误码、§7.2 隐藏已采纳后 closed 状态）。见 defects.md。
- **仍开放的观察项**：错误表 ATTACHMENT_INVALID 未写 complete/ready（§6.5 正文已写，用例 SEC-IMG-017 / 026 已覆盖并标「待附件模块」）；「实现缺样例」条目仍留在观察项下（共用样例已补齐为 127 条，DEF-003 已 Verified）。
- 无其他 Open 缺陷。DEF-001–004 均为 Verified。KaTeX 版本不一致、种子脚本偶发失败已关闭。

### 未完成项
- **第 15 条第 8 款用例未开始**：产品经理称已修改规则第 15 条（章节引用、课程状态机、关闭/重开路径、409 message 不做契约、取消或更改采纳通知口径）。该补充任务已按用户要求取消，不新建 test-cases-v2.18.md。恢复工作时须先逐条核对 `prd-rules-v1.0.md` 原文，原文没有的不写用例，再基于未改动的 v2.17 新建下一版。
- **后端修复后的复测未做**：待后端修完 api.md 四处冲突的残留（DEF-005）以及通知/搜索读取接口后，再做只读复测。
- **通知/搜索联调前门禁未过**：NTF-020 / SRCH-015。api.md 已文档化相关路径；写入侧有 `qa-notifier.ts` 与 `member_removed`，但 AppModule 未挂通知或搜索模块，src 下无对应 HTTP 控制器。
- **前端第 15 条复测遗留**：问答相关接口层用例仍标「随问答模块」，Mock 通过不能代替后端联调。前端自定、未写入用例的口径包括选择器「（未发布）」等提示文案，以及把自己回答上的「取消采纳」与「采纳」按钮一并隐藏（规则原文只写不显示采纳按钮）。
- 「随问答模块」「待附件模块」用例仍待相应模块交付后执行。


## 2026-11-19 恢复

用户已通知继续（产品经理会话转达「继续吧」）。从 11 月 11 日暂停记录恢复，先逐条核对 `prd-rules-v1.0.md` 第 15 条第 8 款原文，再基于未改动的 v2.17 新建 v2.18。未联络其他 agent，未改前后端代码、共用样例或共享库，未跑大规模测试。

### 本轮完成
- 新建 `/workspace/dayi-qa/test-cases-v2.18.md`，共 403 条（P0 378，P1 25）。v2.17 原件保留，hash 未变。
- **新增 7 条**：COURSE-053、COURSE-054、QST-040、QST-041、QST-042、QST-043、NTF-021。
- **改动 12 条**：COURSE-042、COURSE-046、ADMIN-013、QST-039、ANS-032、CMT-025、ACCEPT-004、ACCEPT-005、ACCEPT-013、ACCEPT-014、ACCEPT-019、NTF-012。
- 第 8 款写入内容：允许的课程状态迁移与改回 draft 的 409 INVALID_STATE；关闭/重开路径 `PATCH /questions/:id` 与 `{ "status": "closed" }` / `{ "status": "open" }`，作者或本课老师可操作，重开落态按 api.md §6.3 已写明的「有被采纳 → answered，无 → open」；409 message 不做契约；取消或更改采纳产品上 1 类、码以 api.md §12 为准（可拆 acceptance_changed / acceptance_revoked），原作者与新作者都必须收到。
- **DEF-005 改为 Verified**（只读核文档）：`backend/docs/api.md` mtime 2026-11-19 03:25:28 PT，§6.2 约第 811 行已写草稿提问 409 INVALID_STATE，§7.2 约第 919 行已写 closed 保持 closed。

### 正式 e2e / 门禁（不可验收）
- 只读观察，不是验收：AppModule 已挂 NotificationsModule；存在通知 HTTP 控制器与 `GET /search`、`GET /admin/search`。后端并行补正式 e2e，目录中新出现 `test/qa-content.e2e-spec.ts`、`qa-state.e2e-spec.ts`、`qa-notifications-search.e2e-spec.ts`，`logs/verification-2026-11-19/` 中有按单文件路径跑过的日志（非全量 `npm test`）。不把单文件自跑或自述当验收。
- 本轮未跑大规模测试，避免与并行作业共用本地 Postgres 互相干扰。
- **NTF-020 / SRCH-015 门禁未通过。** 不得进入问答、通知、搜索联调验收。

### 待用户确认（未写成自行猜定的规则）
1. 规则文末接口表与 v1.0.3 仍写「归档后再改（含试图取消归档）409」，与第 15 条第 8 款允许 archived→active 冲突。本版 COURSE-053 以较后的第 8 款为准，请确认并回写接口表。
2. 归档后改名称/描述/学期是否仍 409：第 8 款未写；api.md §5.2 标注待产品经理确认。本版仍按既有归档只读口径断言（COURSE-042 / 046、ADMIN-013）。
3. 重开「按实际情况」是否即为 api.md §6.3 所写「有被采纳 → answered，无 → open」（QST-042 暂按此执行）。
4. draft→archived 的错误码是否即为 409 INVALID_STATE（规则只对「改回 draft」写了该码；COURSE-054 采用 api.md 已写的 409）。

### 仍阻塞 / 未完成
- 待后端正式全量 e2e 交付后，再只读验收问答、通知和搜索，并复核 NTF-020 / SRCH-015。
- 「随问答模块」「待附件模块」用例仍待相应模块交付后执行。
- 前端遗留：选择器「（未发布）」文案、把自己回答上的「取消采纳」与「采纳」一并隐藏（规则原文只写不显示采纳按钮）。


## 2026-11-19 续（v2.19 / 前端固定包 / 后端 694 快照）

时间均为 America/Los_Angeles（当时为 PST）。未改前后端原件、共用样例或共享库，未联络其他 agent，未建 Page，未追活动源码重复取包。11 月 11 日暂停节与上方「2026-11-19 恢复」原文未改。

### 用例 v2.19
- 新建 `/workspace/dayi-qa/test-cases-v2.19.md`（mtime 2026-11-19 03:47:53 PT，247400 字节，sha256 fc3079c2fcdd8e94d2f806cadf0f991037c00af7c928f9ad71b8300b1988f0c1）。共 404 条（P0 相关 379，P1 相关 25）。v2.18 原件保留，hash 仍为 306e49ebed977a64f432ea9934da4f53b3b21a98edd95da14bdff90655bd661d。
- **新增 1 条**：QST-044（隐藏期间 PATCH status：作者/本课老师 409 INVALID_STATE，已登录其他人只断言 HTTP 404，须先 unhide；回答/追问/点赞/采纳仍允许）。
- **改动 8 条**：COURSE-042、COURSE-046、COURSE-053、COURSE-054、ADMIN-013、QST-042、QST-043、NTF-020。另对 CMT-025、ACCEPT-019、ACCEPT-013 作说明性勘误。
- 依据已落盘第 15.8、15.9 条：QST-042 按原文断言重开有已采纳 → answered、否则 open；课程允许迁移与改回 draft / draft→archived 的 409；归档后改 name/description/term 或混入其他字段 409；draft/active 同状态不报错。v2.18 待裁定 1–4 项已关闭。
- **Blocked / 待裁定仅 QST-043**：只改 status 时 editedAt、混合正文/标题+status 时老师错误码；api.md §6.3 仅为候选，本条不作为可执行通过/失败。

### 前端固定验收包（03:36 PT，非后续版本）
- 本批：`/workspace/qa-site-frontend.zip`，240970 字节，mtime 2026-11-19 03:36:30 PT，sha256 1349bbc1077a64d0c232f084e8b8762001624b38e9852e5566f5f8a6cf382f11。独立副本：`frontend-review/qa-site-frontend-retest-rule158-zip-20261119-0336`（包名 qa-site-frontend 0.3.3，KaTeX 0.19.1 + overrides）。PM 已让前端继续补通知/搜索，本包只作固定批次验收。
- 先前 15.8 过程包快照保留：`frontend-review/qa-site-frontend-retest-rule158-zip-20261119`（当时 zip 237209 字节，sha256 b377fb85d15cf74a619a1a8e3da7340658d87407df5363f436b8b7227f16b994）；原 zip 路径已被本批覆盖，不回写。
- 自报 `check:rule15` 106/106：脚本含 106 条运行时断言，本轮只读未复跑，不盲信。Mock 已按 15.8 / 15.9 覆盖合法课程迁移、改回 draft / draft→archived 的 409、归档后改名或混字段 409、单独取消归档、隐藏期间 PATCH status 作者/老师 409 与其他人 404，以及隐藏期间仍可回答/追问/点赞/采纳。
- **通知不能判全量通过。** 新开 DEF-006（追问不生成 `new_comment`）、DEF-007（老师移除不写入 `member_removed`）、DEF-008（无 `DELETE /answers/:id`，软删已采纳无法自动取消采纳）、DEF-009（匿名提问操作者的 actor 未打码）。搜索仅有 list 复用的子串过滤，无独立 GET /search、GET /admin/search Mock，不判全量通过。
- 建议联调范围：以后端 03:37:31 快照行为（或经增量复测的后续交验树）为后端基线，以前端本 03:36 固定包为前端基线；先对 15.8 / 15.9 状态机、关闭/重开、隐藏期间改 status、已落地的采纳通知读写做对照。通知五类与搜索不得按本前端包全量通过来预验收。隐藏/软删后再采纳的错误码（本包 Mock 409，该后端快照记录为可见 400 / 不可见 404）及 `entityId` 语义，待规则落盘后再作为精确标准，联调时只记录实际响应，不预判对错。不要用活动源码或未交验的 711 增量替换上述基线。

### 后端 694 快照（阶段性验收，已另出报告）
- 独立验收报告：`/workspace/dayi-qa/backend-review-20261119.md`。验收对象为 2026-11-19 03:37:31 PT 源码快照，不是其后活动目录。
- 该快照：指定 87 + 全量 566 + 路径修正补样例 128 = 694 通过，build / tsc 通过，库已清理。NTF-020 / SRCH-015 对该快照可记为通过。DEF-005 仍为 Verified。
- **711 增量未收到稳定包且未验收，不得把全量门禁写成最终通过。** 与 694 快照不可混淆。本执行器未再跑后端测试。

### 仍阻塞 / 未完成
- QST-043 待规则落盘后再写精确断言。口头 409 / entityId 补充同样待原文核证。
- 711 增量若补交稳定包，须另做独立验收，不能沿用 694 快照结论。
- 前端通知/搜索缺口（DEF-006–009）待后续固定包再核；本轮不追活动源码。
- 「待附件模块」用例仍待附件模块交付后执行。


## 2026-11-19 续 2（规则 15.10 / v2.20，后续批次）

时间均为 America/Los_Angeles（当时为 PST）。本段与上方 batch02（v2.19、前端 03:36 固定包、后端 03:37:31 / 694 快照）分批记账，互不改写。未改前后端原件、共用样例或共享库，未联络其他 agent，未建 Page，未用第 15.10 条重判冻结包，未跑 711 或冻结包复测。

### 规则核证
- 查核时 `/workspace/dayi-qa/prd-rules-v1.0.md` mtime 2026-11-19 03:50:09 PT，大小 55271 字节，sha256 195d269a2e996969e675f077f541e1d1e7ce73a238752fc7ee510831dd584fc8，与 PM 所称一致；同目录 `prd-rules-v0.3.md` cmp 一致。
- 第 15.10 条原文（约第 66–68 行）：PATCH 问题只改 status 时不更新 editedAt，editedAt 仅在标题或正文实际改变时更新；非作者的本课老师可改 status，但不可改标题或正文；混提交 status 与标题或正文返回 403 FORBIDDEN，整单拒绝、无副作用；不可见问题仍优先 404；隐藏问题的含 status 请求仍按第 15.9 条限制处理；不扩展字段权限。
- 第 15.10 条未写入隐藏/软删后再采纳的错误码，也未写 acceptance_changed.entityId / answer_accepted 的 entity 指向。口头补充仍不得当精确标准。

### 用例 v2.20
- 新建 `/workspace/dayi-qa/test-cases-v2.20.md`（mtime 2026-11-19 03:53:07 PT，252931 字节，sha256 d393a632b8877854846cb2fae96f0008130c35e51fc31b85895ae9e0153d1106）。共 405 条（P0 相关 380，P1 相关 25）。v2.19 原件保留，hash 仍为 fc3079c2fcdd8e94d2f806cadf0f991037c00af7c928f9ad71b8300b1988f0c1。
- **新增 1 条：** QST-045（隐藏期间混合 status 与标题/正文：作者/本课老师仍 409 INVALID_STATE，不得改按 403 判定；已登录不可见者优先 HTTP 404）。
- **改动 1 条：** QST-043 按第 15.10 条改为精确断言（只改 status 不更新 editedAt；老师混合请求 403 FORBIDDEN、整单无副作用；作者仅改 status 亦不更新 editedAt；作者实际改标题或正文时更新 editedAt）。本版无 Blocked 用例。
- **批次声明：** QST-043 / QST-045 属于 195d269a… 后续批次，未在 711 / batch02 冻结包上验收。

### 仍阻塞 / 未完成
- 711 增量仍未收到稳定包、未验收；全量门禁不得写成最终通过。
- 口头 409 / entityId 仍待规则再落盘。
- DEF-006–009 与前端通知/搜索缺口仍属 batch02 冻结包观察，待后续固定包再核，不在本段用 15.10 改判。
- 「待附件模块」用例仍待附件模块交付后执行。

## 2026-11-19 续 3（纠正 711 状态；前端 batch02 实测）

本节纠正此前「续」「续 2」中两处过时表述，并记录本轮实测。不改写 2026-11-11 暂停原文，也不静默改写历史各「续」段落。

### 纠正

- **711 已验收**：主包+fixture 于 2026-11-19 03:46 PT 收到，另一工作流已独立完成并交 PM。报告 `/workspace/dayi-qa/backend-review-711-20261119.md`。双包 hash 通过；state 51/51；全量 13 suites、711/711、0 skipped；build/tsc 通过；隔离库清理。§10 失败无副作用、§12 entityId GET 通过。后端有限联调以该 711 包内 a048 规则为基线，不含 15.10 / QST-043。不得再用「未收到稳定包且未验收」描述 711。
- **03:36 包不是 batch02**：03:36 PT `/workspace/qa-site-frontend.zip`（240970，`1349bbc1…`）只是过程包。官方 batch02 为 `/workspace/qa-site-frontend-20261119-batch02.zip`（250646，`11aa607a…79519`）。历史段落里把 03:36 叫成 batch02 的写法以本节为准作废。

### 前端 batch02 实测（2026-11-19 03:54–03:58 PT）

独立副本：`/workspace/dayi-qa/frontend-review/qa-site-frontend-retest-batch02-20261119/`。文档快照 a048 规则 + api.md `66f5d9b0…`。不用 15.10 重判。下列命令均在该副本 `qa-site-frontend/` 当场执行，日志在 `logs-qa-review/`：

- `npm ci`：exit 0，added 516 packages
- `npm run check:markdown`：exit 0，1.863s，共用样例 127/127
- `npm run check:katex`：exit 0，0.992s，5/5 + 10/10
- `npm run check:moderation`：exit 0，0.730s，125/125
- `npm run check:rule15`：exit 0，0.782s，106/106
- `npm run check:notify-search`：exit 0，0.723s，57/57
- `npm run check`：exit 0，5.247s（上述五项串联同结果）
- `npm run lint`：exit 0，4.165s；`npx eslint -f json` 计 91 文件、0 error、0 warning
- `npm ls katex --all`：exit 0，仅 katex@0.19.1
- `npm run build`：exit 0，8.089s，Next.js 16.4.6，Compiled 3.5s
- QA 专用脚本（未改产品代码）`node --import ./scripts/markdown-check-register.mjs ../qa-scripts/verify-batch02-defs.ts`：exit 1，0.662s，**18/20**。失败仅为隐藏期间老师混 body/title+status 实为 403 FORBIDDEN，期望 409 INVALID_STATE。

结论摘要：DEF-006–009 在本包已修复并 Verified（009 采纳操作者路径由 QA 脚本 6/6 与补充证据 94c2a2a5… 补测）。新开 DEF-010 Open（15.9 / api.md §6.3 已要求隐藏含 status 混请求为 409，不是只在 15.10 才有）。自报缺口：退课按钮、删追问、后台搜索 UI 不阻塞有限联调（属 MVP 缺口）；删自己的通知阻塞完整通知 MVP（规则第 9 节、api.md §12），不阻塞五类生成/已读/打码这一层；31 次限流是测试覆盖缺口，Mock 已实现 30 次上限。真实联调未开始。不能放行前端全量，也不能把后端 711 通过写成整体上线。完整命令、hash 与分类见 `/workspace/dayi-qa/frontend-review-batch02-20261119.md`。

### 仍阻塞 / 未完成

- DEF-010 仍 Open（针对 batch02 包）。后续 batch03 最小修复包已落地待独立核 hash 与增量验证，不得用其通过覆盖本包缺陷记录。
- 真实前端×711 有限联调尚未开始。
- 删通知、后台搜索 UI、删追问、学生退课按钮等缺口仍在，按独立报告分类。
- v2.20 / 15.10 批次未在冻结包上验收；QST-045 措辞待下一版收窄。
- 未联络其他 agent，未建 Page，未改用例文件，未改产品代码。

## 2026-11-19 续 4（前端 batch03 增量实测）

在完成 batch02 报告之后，对独立最小修复包做增量验证。不覆盖 batch02 包与 DEF-010 对该包的 Open 结论。不用 batch02 日志冒充本包实测。

### 包校验

- zip：`/workspace/qa-site-frontend-20261119-batch03.zip`，251272 字节，mtime 2026-11-19 03:54:51 PT，sha256 `c4e8a95e1ebdf3a78f518cc848e2bf3062e220362c30f4e8e5376c57ebc8735b`（一致）。
- manifest：整文件 7573 字节 sha256 `ff52d381c9dce943982194430ed5baa050fa974ad12afd689ea4a8f261290a30`；声明的 `121c9f93…eec8b332` 是去掉文末自述段后的 7443 字节正文 hash，复算一致。
- 文档：规则 195d（15.10）、api.md 仍为 `66f5d9b0…`。独立副本 `frontend-review/qa-site-frontend-retest-batch03-20261119/`（103 文件）。相对 batch02 只改 handlers.ts、check-rule15.ts、check-notify-search.ts 与 README。

### 实测（2026-11-19 04:02–04:03 PT，副本 qa-site-frontend/）

- `npm ci`：exit 0，6.595s，516 packages
- `npm run check:markdown`：exit 0，1.743s，127/127
- `npm run check:katex`：exit 0，1.083s，5/5 + 10/10
- `npm run check:moderation`：exit 0，0.725s，125/125
- `npm run check:rule15`：exit 0，0.716s，**110/110**
- `npm run check:notify-search`：exit 0，0.710s，**59/59**
- `npm run check`：exit 0，5.020s，分项同上
- `npm run lint`：exit 0，4.353s；eslint json 91 文件、0 error、0 warning
- `npm ls katex --all`：exit 0，仅 katex@0.19.1
- `npm run build`：exit 0，8.106s，Next.js 16.4.6，Compiled 3.3s
- QA 脚本 `verify-batch03-defs.ts`（与 batch02 同一套断言，未改产品代码）：exit 0，0.660s，**20/20**。隐藏期间老师混 body/title+status 现为 409；DEF-009 list/markRead 仍通过。

判定：增量 409 优先首先对照 15.9 / api.md §6.3（batch02 文档已有），不是只用 15.10。包内 110 条含部分 15.10 可见混提交 403 断言，只记本包脚本结果，不重判 batch02，也不是 v2.20 全量验收。

### 仍阻塞 / 未完成

- DEF-010 针对 batch02 包仍为 Open。
- 删通知、后台搜索 UI、删追问、学生退课按钮等缺口本批未补。
- 真实前端 × 711 有限联调仍未开始。不能放行前端全量或整体上线。
- 未联络其他 agent，未建 Page，未改用例与产品代码。完整命令见 `/workspace/dayi-qa/frontend-review-batch03-20261119.md`。

## 2026-11-19 收尾（v2.21 / 当前交付状态校正）

仅文档收尾，无新增跑测。当前状态见文首：v2.21收窄合法且非空DTO前提；DEF-010 Verified于batch03，batch02已知缺陷/不得使用。最终以716+batch03开展限定联调，真实联调未做，MVP缺口与manifest整文件交付元数据不一致仍在。历史711、batch02、batch03各报告原文及失败/通过证据保留。未联系agent、未建Page、未改包或manifest。

## 2026-11-19 收尾补记（断言误报隔离复跑）

`removed.old-notify-mask` 首次真实 HTTP 联调 exit 1 为断言误报，不是产品缺陷。原 evidence 保留未改。已在全新目录恢复同一 batch03+716，专用库 15434，修订脚本复跑 exit 0，68 PASS / 0 FAIL，HTTP 69。详见 `/workspace/dayi-qa-it-rerun-mask-20261119/evidence/REPORT.md`。未联系 agent、未建 Page、未改最终包或原日志。


## 2026-11-19 04:25 PST 限定 HTTP 联调独立复核

原联调证据保留 exit 1、67 PASS / 1 FAIL / 0 SKIP、69 HTTP。唯一 removed.old-notify-mask 经规则第9节与 api.md §12 核实为文案断言误报，不是产品缺陷，原日志不改写。复制脚本并将通知打码文案限定为文档允许集合后，在全新隔离环境（前端13113、后端13114、PG15434）使用同一冻结 batch03 + 后端716复跑，04:24 PST 实际 exit 0、68 PASS / 0 FAIL / 0 SKIP、69 HTTP；Mock关闭，经Next反代。未改产品源码/冻结包，未碰共享5432或重置原环境。报告：`/workspace/dayi-qa-it-rerun-mask-20261119/evidence/REPORT.md`。仅限已列HTTP场景通过，浏览器UI未验，删通知/退课按钮/删追问/后台搜索UI等MVP缺口未消除，不构成整体上线通过。结果已交产品经理。

## 2026-11-19 收尾补记（前端 UI 环境文案与演示入口）

只读核证 `evidence/ui-env-audit.md` 与冻结 batch03 源码后新开 DEF-011 / 012 / 013。与既有 HTTP 新环境 68/68 通过并列，不倒写为 HTTP 失败。未联系 agent、未建 Page、未改冻结包或源码、未重跑有状态联调。


### 2026-11-19 04:45 PST UI 后续验收范围澄清
已实际核对规则第15.4款（第54行）：关闭问题禁止新增回答/追问，原文未禁止作者编辑问题标题/正文。因此此前“缺作者关闭态截图”仅为前端自报动作缺证，不构成必须隐藏问题编辑入口的验收要求；后续须区分问题编辑与回答/追问输入。待DEF-011–013固定修复包后，独立浏览器复核真实登录、Enter搜索、通知安全跳转及按既有规则的作者关闭态，记录前后帧和实际步骤；DEF-014–016留后续队列，不混最小修复批次。
