# 前端进度（2026-11-11 17:43 PT 暂停）

暂停原因：产品经理转达用户要求今天暂停，明天等用户通知再继续。暂停时没有正在跑的任务，工作区干净可构建。

## 今日已完成（check / lint 0/0 / build 全过，zip 已发用户）
- details.reason 选文案：按 api.md 的 error.details[0].reason（同时兼容对象形状）。IMAGE_REFERENCE 显示修改提示，EXTERNAL_URL / DATA_URI / HTML_TAG 显示上传提示，没有 reason 时显示通用文案，不解析 message。
- DEF-004：课程描述表单按 reason 选文案，覆盖 firstFieldError、fieldErrors 和客户端校验。测试已 Verified。DEF-001 和 DEF-003 也已 Verified。
- KaTeX 统一为 0.19.1：katex 锁版本，加 overrides { katex: "$katex" }，check:katex 断言实际版本。
- 规则第 15 条（15.1–15.5）：自己写的回答不显示采纳按钮，CANNOT_ACCEPT_OWN_ANSWER 有对应文案；草稿课程和已关闭问题禁止创建内容；已关闭问题仍可采纳且保持 closed；15.1 的 hide/unhide 已做进 Mock。check:rule15 31/31 通过。已交测试，复测结果还没回来。
- 共用样例 127/127；zip 为 /workspace/qa-site-frontend.zip（234,364 字节）。

## 未完成 / 明天待办（等用户通知）
1. 规则 15.8（未开始）：
   - 课程状态下拉去掉「改回 draft」；
   - 关闭和重开问题改用 PATCH /questions/:id，请求带 { status: "closed" | "open" }，Mock 同步；
   - 409 按错误码显示文案（检查是否有遗漏）。
2. 等测试复测规则第 15 条。
3. 等后端修 api.md：已同意改 §1.1、§1.2、§7、§8、§10，删除 ALREADY_ACCEPTED_OWN。改完后对照前端实现核对。
4. 问答模块接口就绪后联调：hide/unhide/restore、includeDeleted、规则 9 的计数、规则 15。
5. 规则 15.6：通知和搜索需在问答联调前补齐。


---

# 前端进度（2026-11-19 03:22 PT 起继续）

恢复依据：产品经理聊天中用户于 2026-11-19 说「继续吧」。本次恢复已授权；未将更长原话当作长期权限，只做既有前端任务（规则 15.8）。未克隆、未推送、未发布、未做真实接口联调、未联系其他 bot。项目 `/workspace/qa-site-frontend` 不是 git 仓库，无 remote。

## 本次已完成（规则 15.8）
- 课程状态：UI 不提供改回 draft 等非法选项；Mock 只允许 draft→active、active→archived、archived→active；归档后只放行单独 `{ status: "active" }`。老师课页增加归档 / 取消归档（负责人）；后台编辑下拉按合法迁移过滤，归档课程用单独「取消归档」按钮。
- 关闭 / 重开问题：详情页对作者或本课老师提供「关闭问题 / 重新打开」，走 `PATCH /questions/:id` 的 `status` 字段。Mock：重开按是否有被采纳回答落为 answered 或 open；只改 status 不写 editedAt；同时改正文仅作者可提交。
- 409 仍按错误码选中文文案，不解析服务端 message；非法课程状态迁移有专用提示。
- 此前反馈的 4 处 api.md 不一致（见下）已在现行 api.md 中修好，前端实现无需再等这四项。
- 回归已写入 `scripts/check-rule15.ts`（本次共 73/73）。
- 检查结果（均为真实退出码 0）：
  - `npm run check`：退出码 0。共用样例 127/127；两份样例字节一致（24532 字节）；`check:katex` 通过，依赖树仅 katex@0.19.1（rehype-katex / micromark-extension-math 均为 deduped），`trust: false`；moderation 125/125；rule15 73/73。
  - `npm run lint`：退出码 0，0 error 0 warning。
  - `npm run build`：退出码 0。
- zip：`/workspace/qa-site-frontend.zip`，237209 字节（约 231.6 KiB），102 个文件，前缀均为 `qa-site-frontend/`，已排除 node_modules、.next、.git、tsconfig.tsbuildinfo。

## 先前 4 处 api.md 不一致核对（2026-11-19）
1. `409 CANNOT_ACCEPT_OWN_ANSWER`：已写入 §1.1、§1.2、§10。已修。
2. 草稿课程下提问/回答/追问 `409 INVALID_STATE`：已写入 §1.2、§6.2 及变更记录第 16 项。已修。
3. 已关闭问题的追问（含回答下追问）`409 INVALID_STATE`：已写入 §1.2 及变更记录。已修。
4. 已关闭问题采纳/取消采纳后状态保持 `closed`：已写入 §10 与变更记录。已修。
`ALREADY_ACCEPTED_OWN` 已从现行错误码表移除。

## 待办
1. 等测试复测规则第 15 条（含 15.8）。
2. 问答模块接口就绪后再联调（hide/unhide/restore、includeDeleted、规则 9 计数、规则 15）。本次未做真实接口联调。
3. 规则 15.6：通知和搜索须在问答联调前补齐（仍为 TODO）。15.8 第 4 点（取消/更改采纳通知拆成 `acceptance_changed` / `acceptance_revoked`，原作者与新作者都收到）未在本次扩展实现，仍随通知模块。
4. 规则 15.7：前端须保持仅一份 KaTeX 0.19.1 且 `trust: false`（每次构建核验）。

## 阻塞 / 需确认
- api.md §5.2 自行注明：规则 15.8 原文没写「归档课程改名称 / 描述是否仍 409」，文档保留「归档后只放行单独的 status: active」，**待产品经理确认**。前端与 Mock 按现行 api.md 实现，未自行放宽。
- 变更记录 v1.0.3 仍写「归档后再改（含试图取消归档）409」，已被变更记录第 16 项推翻。以 §5.2 与第 16 项为准。
- 隐藏中的问题（对外 status 为 `hidden`）是否允许 `PATCH status: closed|open`：规则与 api.md 均未写。Mock 返回 `409 INVALID_STATE`，详情页不提供按钮，避免误覆盖 `hidden`。需产品或后端补口径。
- 规则 15.6 通知/搜索、以及真实接口联调：按本次授权范围不开展。

---

# 前端进度（2026-11-19 续：补 15.8 通知与 15.9 隐藏权限边界）

同一本地工作流续做。只补已有 15.8 遗漏的通知类型，以及已写入规则/api.md 的隐藏状态权限边界。未做真实联调、远端操作或联系其他 bot。规则文件与 api.md 在本次中途已写入第 15 条第 9 款（规则 mtime 约 03:31 PT，api.md 约 03:33 PT），实现已按落地文本核对。

## 本次已完成
- **采纳通知**（api.md §10、§12）：Mock `accept` / 隐藏已采纳回答按最终结果写入 `answer_accepted`、`acceptance_changed`、`acceptance_revoked`。接收人分别为新作者、被换掉的原作者（与新作者不同时）、被取消的原作者；不通知操作者；重复采纳同一回答或空取消不发通知。写入只存 id，`list`/`markRead` 读取时现算标题，`excerpt` 恒为 `null`；不可见打码为「该内容已不可访问」或「你已被移出课程」，`clickable=false`。通知页、铃铛、个人中心用共用 `notificationHref` / `notificationSummary`，可点击仅跳 `/q/:id`。
- **15.9 隐藏 PATCH status**：作者/本课老师 409，其他人 404；混入正文整单不写入；详情页提示先取消隐藏。回归覆盖 9.5：隐藏期间作者/老师仍可改正文、回答、追问、点赞、采纳；其他学生回答为 404。取消隐藏后可关闭。归档课程仅单独 `{status:active}` 的既有实现与 15.9 一致，未改契约。
- 回归：`scripts/check-rule15.ts` 现 **106/106**（本轮通知相关 21 条，另增隐藏权限/9.5 与混入字段整单拒绝等）。
- 检查结果（真实退出码）：
  - `npm run check`：退出码 0。共用样例 127/127，两份样例字节一致（24532 字节）；KaTeX 仅 0.19.1 且 `trust: false`；`check:moderation` 125/125；`check:rule15` 106/106。
  - `npm run lint`：退出码 0，0 error 0 warning。
  - `npm run build`：退出码 0。
- zip：，240970 字节（约 235.3 KiB），102 个文件，前缀均为 `qa-site-frontend/`，已排除 node_modules、.next、.git、tsconfig.tsbuildinfo。打包时间 2026-11-19 03:36 PT（America/Los_Angeles）。

## 待办
1. 等测试复测规则第 15 条（含 15.8、15.9 与采纳通知）。
2. 问答模块接口就绪后再联调。本次未做真实接口联调。
3. 规则 15.6 其余部分：`new_comment` 生成、退课/移出后的完整打码与学生侧操作者匿名、搜索。须在问答联调前补齐。
4. 规则 15.7：每次构建核验仅一份 KaTeX 0.19.1 且 `trust: false`。

## 阻塞 / 需确认 / 未发明的契约
- **已关闭**：规则第 15 条第 9 款与 api.md 变更记录第 17 项已写入隐藏 PATCH status 权限，以及归档课程仅单独 `status: active`、改名称等仍 409。上一轮「待产品确认 / 隐藏改 status 未写明」两项已落地，前端按现行文档对齐。
- api.md §10 现写：隐藏或已软删的回答不能被采纳，错误为 **`400 INVALID_STATE`**。Mock 与 `check-moderation` 仍为 **`409 INVALID_STATE`**。本次未改，以免静默偏离既有回归；前后端口径待后端/测试确认。
- `acceptance_changed` 的 `entityId`：api.md 只写这类通知「指向回答」，未写是原回答还是新回答。Mock 将 `entityId` 指向**被换掉的原回答**（接收人是原作者）。若后端约定不同需再对齐。
- 通知 `payload.message` 的正向文案模板文档未给（仅有 `new_answer` 示例）。可点击时前端展示类型标签 + 现算标题，不编造官方 message。不可点击时使用文档已写的打码句。
- 跳转未做回答级 hash/锚点：文档未规定，只跳问题详情 `/q/:id`。
- 前端 Mock 仍无 `DELETE /answers/:id`，因软删回答而被动取消采纳的 `acceptance_revoked` 路径未挂上（取消采纳与隐藏已采纳回答已覆盖）。未为此任务发明删除接口。

---

# 前端进度（2026-11-19 batch02：通知/搜索补齐）

同一本地工作流续做。用户已通知继续。只补通知与搜索缺口，未做真实联调、远端操作或联系其他 bot。未覆盖测试正在使用的 `/workspace/qa-site-frontend.zip`（03:36 PT 旧包，sha256 见下），本批独立打包。

开始时文档：规则 `/workspace/dayi-qa/prd-rules-v1.0.md` mtime 2026-11-19 03:31 PT，sha256 `a0486e78c91c2ae7aa71afb37beeb0e2346eb92864c5bf2b70d13cddb579d3b4`。api.md 在本批开始时已是 03:39 PT 更新版（相对上一批 03:33 的包），sha256 `66f5d9b0f657c5821ecacc170efa6a2365a816916a7a087743e0cf186f55ca92`，变更记录第 18 项已将「采纳隐藏/软删回答」从 400 改为可见者 409、不可见优先 404，并写明 entityId 指向。

## 本次已完成（Mock / 前端，非真实联调）
- Mock `DELETE /answers/:id` 及前端删除入口与 `deleteAnswer` API。
- `new_comment` 接收人、去重、自操作不通知。
- 退课/被移出（`leaveCourse` / `removeMember` 写 `member_removed`）、隐藏/软删的通知读取打码；list 与 markRead 一致；匿名序列化按 4.5（seed 改为存真实作者 id，读取时打码）。
- 前台 `GET /search`、后台 `GET /admin/search` Mock 与 API；首页搜索展示 snippet、分页；去掉未文档化的 `type=question`。
- 采纳隐藏/软删：可见 409，不可见 404，错误不带正文。
- 新回归 `scripts/check-notify-search.ts`，已纳入 `npm run check`。

## 检查结果（真实退出码，均为 Mock/静态检查，不是真实联调通过）
- `npm run check`：退出码 0。样例 127/127；KaTeX 仅 0.19.1 且 trust:false；moderation 125/125；rule15 106/106；notify-search 57/57。
- `npm run lint`：退出码 0，0 error 0 warning。
- `npm run build`：退出码 0。

## 打包
- 旧包未覆盖：`/workspace/qa-site-frontend.zip`，240970 字节，mtime 2026-11-19 03:36 PT（America/Los_Angeles），sha256 `1349bbc1077a64d0c232f084e8b8762001624b38e9852e5566f5f8a6cf382f11`。
- 本批独立包（未覆盖旧 zip）：`/workspace/qa-site-frontend-20261119-batch02.zip`，250646 字节（约 244.8 KiB），103 个文件，sha256 `11aa607a852170ac2498cc88c1d7fad4586076b409c461db7452e1e036479519`，打包时间 2026-11-19 03:49 PT（America/Los_Angeles）。
- 验收 manifest：`/workspace/qa-site-frontend-20261119-batch02.manifest.md`（sha256 见同名 `.sha256` 侧文件）。
- 文档快照：`/workspace/qa-site-frontend-20261119-batch02-docs/prd-rules-v1.0.md`、`api.md`（hash 与结束时源文件一致）。
- 本批完成后该 zip/manifest 不再覆盖；后续变动另批。

---

# 前端进度（2026-11-19 batch03：15.10 与 DEF-009 通知证据）

在只读核验 batch02 固定包之后另开本批。未覆盖 03:36 通用包、batch02 zip/manifest/快照。未改后端文档，未做真实联调。

规则第 15 条第 10 款已于 2026-11-19 03:50 PT 落盘（规则 sha256 见本批快照）。batch02 对可见问题的只改 status / 老师混提交 403 已符合；但对**隐藏问题老师混提交 title/body+status** 先走内容权限返回 403，与 15.9/15.10 及 api.md §6.3「隐藏期间含 status 一律 409」不符。本批将隐藏含 status 的判断提前为 409，并补回归。同时把 DEF-009 匿名操作者通知 actor 打码断言写入 `check:notify-search`（batch02 代码已能打码，但包内测试只覆盖详情/搜索）。

检查结果（Mock/静态，非真实联调）：见本批 manifest。

---

# 前端进度（2026-11-19 batch04：真实模式入口与会话防线）

在冻结 batch03 隔离联调与 UI 取证之后另开本批。未覆盖 03:36 通用包、batch02/batch03 zip/manifest、也未改隔离目录或已占用的 13103/13104/15433 服务。未改后端文档，未做远端操作。

本批只修真实模式下的产品文案与入口/会话防线：演示按钮与演示密码仅 Mock 渲染；`loginAs` 真实模式 403 且不改会话；`restoreSession` 忽略并清除残留 mock 存储键；页脚 Mock 提示随模式显示，版本号来自 package.json。未处理已读徽标同步、390px 弹窗裁切/底部导航遮挡（交测试登记）。

检查结果见本批 manifest。不能仅凭本批 HTTP/脚本断言声称浏览器 UI 已通过。
