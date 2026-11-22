/**
 * 回答/追问 hide / unhide / restore 的 Mock 行为回归（规则 v1.0.7 第 6 条，api.md 第 7.2、8.1 节）。
 * 后端问答模块尚未实现，本脚本只验证前端 Mock 层与规则一致，联调时以真实接口为准。
 *
 * 运行：npm run check:moderation
 */
import { db, getUser } from "@/mocks/store";
import { MockApiError, mockAdmin, mockAnswers, mockComments, mockModeration, mockQuestions } from "@/mocks/handlers";
import type { Answer, Comment, Question } from "@/lib/types";

let failed = 0;
let passed = 0;
function check(name: string, ok: boolean, detail = "") {
  if (ok) {
    passed += 1;
    console.log(`PASS  ${name}`);
  } else {
    failed += 1;
    console.log(`FAIL  ${name} ${detail}`);
  }
}
function user(id: string) {
  const u = getUser(id);
  if (!u) throw new Error(`seed user ${id} missing`);
  return u;
}
function expectErr(name: string, fn: () => unknown, status: number, code: string) {
  try {
    fn();
    check(name, false, "未抛错");
  } catch (e) {
    const err = e as MockApiError;
    check(name, err instanceof MockApiError && err.status === status && err.code === code, `实际 ${err.status} ${err.code}`);
  }
}
const ids = (r: { data: { id: string }[] }) => r.data.map((x) => x.id);

// 种子：c-ds 负责人 u-wang，共同授课 u-zhao，学生 u-li/u-zhang/u-chen；u-liu 是 c-math 的老师（非 c-ds 成员）
const wang = user("u-wang");
const zhao = user("u-zhao");
const li = user("u-li");
const zhang = user("u-zhang");
const chen = user("u-chen");
const liu = user("u-liu");
const admin = user("u-admin");

const q1 = db.questions.find((q) => q.id === "q-001")!;
check("种子：q-001 已有采纳回答 a-001", q1.acceptedAnswerId === "a-001" && q1.hasAcceptedAnswer);

console.log("\n— 权限（api.md 7.2：非成员 404、本课学生 403）—");
expectErr("非本课成员的老师 hideAnswer → 404 NOT_FOUND", () => mockModeration.hideAnswer(liu, "a-001", true), 404, "NOT_FOUND");
expectErr("管理员走前台 hideAnswer → 404 NOT_FOUND", () => mockModeration.hideAnswer(admin, "a-001", true), 404, "NOT_FOUND");
expectErr("本课学生 hideAnswer → 403 FORBIDDEN", () => mockModeration.hideAnswer(li, "a-001", true), 403, "FORBIDDEN");
expectErr("本课学生 restoreAnswer → 403 FORBIDDEN", () => mockModeration.restoreAnswer(li, "a-001"), 403, "FORBIDDEN");
expectErr("非本课成员 hideComment → 404 NOT_FOUND", () => mockModeration.hideComment(liu, "cm-001", true), 404, "NOT_FOUND");
expectErr("本课学生 hideComment → 403 FORBIDDEN", () => mockModeration.hideComment(li, "cm-001", true), 403, "FORBIDDEN");
expectErr("本课学生 restoreComment → 403 FORBIDDEN", () => mockModeration.restoreComment(li, "cm-001"), 403, "FORBIDDEN");
expectErr("不存在的回答 → 404", () => mockModeration.hideAnswer(wang, "a-nope", true), 404, "NOT_FOUND");

console.log("\n— 隐藏已采纳回答（先取消采纳，补发通知）—");
const notifBefore = db.notifications.length;
const hid = mockModeration.hideAnswer(zhao, "a-001", true);
check("共同授课老师隐藏成功，hiddenAt 非空", !!hid.data.hiddenAt && hid.data.deletedAt === null);
check("取消采纳：问题 acceptedAnswerId 为空、hasAcceptedAnswer=false、状态回到 open", q1.acceptedAnswerId === null && q1.hasAcceptedAnswer === false && q1.status === "open");
check("返回的回答 isAccepted=false", hid.data.isAccepted === false);
const revoked = db.notifications.slice(0, db.notifications.length - notifBefore).filter((n) => n.type === "acceptance_revoked");
check("补发 1 条 acceptance_revoked 通知给原回答作者", revoked.length === 1 && db.recipients[revoked[0].id] === "u-wang");
const notifAfterHide = db.notifications.length;
check("再次 hide 幂等 200，不重复补发通知", mockModeration.hideAnswer(zhao, "a-001", true).data.hiddenAt === hid.data.hiddenAt && db.notifications.length === notifAfterHide);

console.log("\n— 可见性 —");
check("学生 u-li 看不到被隐藏的回答", !ids(mockAnswers.list(li, "q-001")).includes("a-001"));
check("学生 u-chen 看不到被隐藏的回答", !ids(mockAnswers.list(chen, "q-001")).includes("a-001"));
const teacherView = mockAnswers.list(zhao, "q-001").data.find((a) => a.id === "a-001");
check("老师看得到被隐藏的回答，且带 hiddenAt", !!teacherView?.hiddenAt);
mockModeration.hideAnswer(wang, "a-002", true);
check("作者 u-zhang 仍看得到自己被隐藏的回答（api.md 第 7 节）", ids(mockAnswers.list(zhang, "q-001")).includes("a-002"));
check("其他学生 u-li 看不到 a-002", !ids(mockAnswers.list(li, "q-001")).includes("a-002"));
expectErr("已隐藏的回答不能被采纳 → 409 INVALID_STATE", () => mockAnswers.accept(wang, "q-001", "a-002"), 409, "INVALID_STATE");
check("取消隐藏 a-002 成功且幂等", mockModeration.hideAnswer(wang, "a-002", false).data.hiddenAt === null && mockModeration.hideAnswer(wang, "a-002", false).data.hiddenAt === null);
check("取消隐藏不会自动恢复采纳", mockModeration.hideAnswer(wang, "a-001", false).data.isAccepted === false && q1.acceptedAnswerId === null);
check("取消隐藏后学生又能看到 a-001", ids(mockAnswers.list(li, "q-001")).includes("a-001"));

console.log("\n— 追问 —");
const c1 = mockModeration.hideComment(wang, "cm-001", true);
check("老师隐藏追问成功，hiddenAt 非空", !!c1.data.hiddenAt);
check("再次 hide 追问幂等", mockModeration.hideComment(wang, "cm-001", true).data.hiddenAt === c1.data.hiddenAt);
const commentIds = (u: typeof li) => ids(mockComments.list(u, "q-001", "a-001"));
check("其他学生看不到被隐藏的追问", !commentIds(chen).includes("cm-001"));
check("追问作者 u-li 看得到", commentIds(li).includes("cm-001"));
check("老师看得到且带 hiddenAt", !!mockComments.list(wang, "q-001", "a-001").data.find((c) => c.id === "cm-001")?.hiddenAt);
check("取消隐藏追问成功且幂等", mockModeration.hideComment(wang, "cm-001", false).data.hiddenAt === null && mockModeration.hideComment(wang, "cm-001", false).data.hiddenAt === null);
check("取消隐藏后学生又能看到", commentIds(chen).includes("cm-001"));

console.log("\n— restore（从软删恢复）—");
const a2 = db.answers.find((a) => a.id === "a-002")!;
a2.deletedAt = new Date().toISOString();
check("软删回答不在默认列表（老师也不在）", !ids(mockAnswers.list(wang, "q-001")).includes("a-002"));
check("教师管理入口（includeDeleted）可见", ids(mockAnswers.list(wang, "q-001", "createdAt", { includeDeleted: true })).includes("a-002"));
expectErr("学生 includeDeleted → 403 FORBIDDEN（回答列表）", () => mockAnswers.list(li, "q-001", "createdAt", { includeDeleted: true }), 403, "FORBIDDEN");
expectErr("非本课成员 includeDeleted → 404 NOT_FOUND（回答列表）", () => mockAnswers.list(liu, "q-001", "createdAt", { includeDeleted: true }), 404, "NOT_FOUND");
check("includeDeleted 返回的软删回答带 deletedAt，正文照常返回", (() => { const x = mockAnswers.list(wang, "q-001", "createdAt", { includeDeleted: true }).data.find((a) => a.id === "a-002"); return !!x?.deletedAt && x.body.length > 0; })());
check("restoreAnswer 成功，deletedAt 清空", mockModeration.restoreAnswer(wang, "a-002").data.deletedAt === null && ids(mockAnswers.list(li, "q-001")).includes("a-002"));
check("restoreAnswer 幂等（未软删再 restore 返回 200）", mockModeration.restoreAnswer(wang, "a-002").data.deletedAt === null);
const cm1 = db.comments.find((c) => c.id === "cm-001")!;
cm1.deletedAt = new Date().toISOString();
check("软删追问不在默认列表", !commentIds(wang).includes("cm-001"));
check("restoreComment 成功", mockModeration.restoreComment(zhao, "cm-001").data.deletedAt === null && commentIds(li).includes("cm-001"));

console.log("\n— 计数口径（规则 v1.0.7 第 8 条）：只统计未隐藏且未软删，所有查看者数字相同 —");
const countsFor = (u: typeof li) => {
  const fromList = mockQuestions.list(u, { courseId: "c-ds" }).data.find((q) => q.id === "q-001")!;
  const fromDetail = mockQuestions.detail(u, "q-001").data;
  return { list: [fromList.answerCount, fromList.commentCount], detail: [fromDetail.answerCount, fromDetail.commentCount] };
};
const q1Counts = (u: typeof li = li) => countsFor(u).list.join(",");
const a1Comments = () => mockAnswers.list(wang, "q-001").data.find((a) => a.id === "a-001")!.commentCount;
check("基线：q-001 answerCount=2、commentCount=2，a-001.commentCount=2", q1Counts() === "2,2" && a1Comments() === 2);

mockModeration.hideAnswer(wang, "a-002", true);
check("隐藏回答：列表 answerCount 减一（2→1）", q1Counts() === "1,2");
check("学生、老师、作者看到的数字相同，列表与详情一致", ["1,2"].every((v) => [li, chen, zhang, wang, zhao].every((u) => { const c = countsFor(u); return c.list.join(",") === v && c.detail.join(",") === v; })));
check("老师在详情页仍看得到被隐藏的回答（计数与可见性互不影响）", ids(mockAnswers.list(wang, "q-001")).includes("a-002"));
mockModeration.hideAnswer(wang, "a-002", true);
check("重复 hide 不重复扣减", q1Counts() === "1,2");
mockModeration.hideAnswer(wang, "a-002", false);
mockModeration.hideAnswer(wang, "a-002", false);
check("unhide 加一且重复 unhide 不重复加（回到 2,2）", q1Counts() === "2,2");

mockModeration.hideAnswer(wang, "a-001", true);
check("隐藏有 2 条追问的回答：问题 commentCount 同步扣掉其下追问（2,2→1,0）", q1Counts() === "1,0");
check("回答自身 commentCount 仍只统计它下面的追问（=2）", a1Comments() === 2);
mockModeration.hideAnswer(wang, "a-001", false);
check("取消隐藏回答：计数恢复（2,2），且不会自动恢复采纳", q1Counts() === "2,2" && q1.acceptedAnswerId === null);

mockModeration.hideComment(wang, "cm-002", true);
check("隐藏回答下的追问：问题 commentCount 与回答 commentCount 各减一", q1Counts() === "2,1" && a1Comments() === 1);
mockModeration.hideComment(wang, "cm-002", true);
check("重复 hideComment 不重复扣减", q1Counts() === "2,1" && a1Comments() === 1);
mockModeration.hideComment(wang, "cm-002", false);
check("unhideComment 恢复", q1Counts() === "2,2" && a1Comments() === 2);

// 隐藏和软删是两个独立状态：两个都解除才重新计入
mockModeration.hideAnswer(wang, "a-002", true);
db.answers.find((a) => a.id === "a-002")!.deletedAt = new Date().toISOString(); // 等同 DELETE /answers/:id（软删）
check("既隐藏又软删：只计一次扣减（仍为 1）", q1Counts() === "1,2");
mockModeration.hideAnswer(wang, "a-002", false);
check("只解除隐藏、仍软删：不计入（仍为 1）", q1Counts() === "1,2");
mockModeration.restoreAnswer(wang, "a-002");
check("再解除软删：计入（2,2）", q1Counts() === "2,2");

const cmDel = db.comments.find((c) => c.id === "cm-001")!;
cmDel.deletedAt = new Date().toISOString();
check("软删追问：读取时即不计入（2,1），回答 commentCount=1", q1Counts() === "2,1" && a1Comments() === 1);
mockModeration.restoreComment(wang, "cm-001");
check("restoreComment 后计入（2,2）", q1Counts() === "2,2" && a1Comments() === 2);

// 新建内容计入，隐藏后扣减
const newAns = mockAnswers.create(li, "q-001", "补充回答").data;
check("新建回答 answerCount +1（3）", q1Counts() === "3,2");
const newCm = mockComments.create(zhang, { body: "再问一句", questionId: "q-001", answerId: "a-001" }).data;
check("新建回答下追问：问题与回答 commentCount 各 +1（3,3）", q1Counts() === "3,3" && a1Comments() === 3);
mockModeration.hideComment(wang, newCm.id, true);
mockModeration.hideAnswer(wang, newAns.id, true);
check("隐藏新建的追问与回答后回到（2,2）", q1Counts() === "2,2" && a1Comments() === 2);
const qc = mockComments.create(chen, { body: "问题下的追问", questionId: "q-001" }).data;
check("问题下直接追问计入问题 commentCount（2,3），不影响回答计数", q1Counts() === "2,3" && a1Comments() === 2);
mockModeration.hideComment(zhao, qc.id, true);
check("隐藏问题下的追问后（2,2）", q1Counts() === "2,2");

// 后台恢复一次清除隐藏与软删，并计入
const statsAnswers = () => mockAdmin.stats(admin).data.answerCount;
const statsBase = statsAnswers();
mockModeration.hideAnswer(wang, "a-002", true);
check("后台 stats.answerCount 与问题计数同一口径：隐藏后减一", statsAnswers() === statsBase - 1 && q1Counts() === "1,2");
db.answers.find((a) => a.id === "a-002")!.deletedAt = new Date().toISOString();
mockAdmin.restoreAnswer(admin, "a-002");
check("后台 restore 清除隐藏与软删并计入（2,2；stats 恢复）", q1Counts() === "2,2" && statsAnswers() === statsBase);
mockModeration.hideComment(wang, "cm-002", true);
db.comments.find((c) => c.id === "cm-002")!.deletedAt = new Date().toISOString();
mockAdmin.restoreComment(admin, "cm-002");
check("后台 restoreComment 计入（2,2）", q1Counts() === "2,2" && a1Comments() === 2);
check("所有计数均 >= 0", db.questions.every((q) => q.answerCount >= 0 && q.commentCount >= 0) && db.answers.every((a) => a.commentCount >= 0));

console.log("\n— includeDeleted（规则 v1.0.7 第 10 条）—");
{
  const cmd = db.comments.find((c) => c.id === "cm-001")!;
  cmd.deletedAt = new Date().toISOString();
  expectErr("学生 includeDeleted → 403（追问列表）", () => mockComments.list(li, "q-001", "a-001", { includeDeleted: true }), 403, "FORBIDDEN");
  expectErr("非本课成员 includeDeleted → 404（追问列表）", () => mockComments.list(liu, "q-001", "a-001", { includeDeleted: true }), 404, "NOT_FOUND");
  expectErr("学生 includeDeleted → 403（问题列表）", () => mockQuestions.list(li, { courseId: "c-ds", includeDeleted: true }), 403, "FORBIDDEN");
  expectErr("非本课成员 includeDeleted → 404（问题列表）", () => mockQuestions.list(liu, { courseId: "c-ds", includeDeleted: true }), 404, "NOT_FOUND");
  const withDel = mockComments.list(wang, "q-001", "a-001", { includeDeleted: true }).data.find((c) => c.id === "cm-001");
  check("老师 includeDeleted 看到软删追问，带 deletedAt 与正文", !!withDel?.deletedAt && !!withDel.body);
  check("默认列表仍不含软删追问", !ids(mockComments.list(wang, "q-001", "a-001")).includes("cm-001"));
  check("includeDeleted 不影响计数（软删追问期间仍为 2,1，与是否 includeDeleted 无关）", (() => { mockAnswers.list(wang, "q-001", "createdAt", { includeDeleted: true }); mockComments.list(wang, "q-001", "a-001", { includeDeleted: true }); return q1Counts() === "2,1"; })());
  mockModeration.restoreComment(wang, "cm-001");
  check("restore 后回到默认列表与计数（2,2）", q1Counts() === "2,2");
}

console.log("\n— 已隐藏的问题（规则 v1.0.7 第 9 条第 5 点）—");
const qh = mockQuestions.create(li, { title: "隐藏测试问题", body: "正文", courseId: "c-ds" }).data;
{
  mockModeration.hide(wang, qh.id, true);
  check("老师隐藏问题成功", db.questions.find((q) => q.id === qh.id)!.status === "hidden");
  for (const [name, who] of [["其他学生 zhang", zhang], ["其他学生 chen", chen]] as const) {
    expectErr(`${name} 打开隐藏问题 → 404`, () => mockQuestions.detail(who, qh.id), 404, "NOT_FOUND");
    expectErr(`${name} 回答隐藏问题 → 404`, () => mockAnswers.create(who, qh.id, "回答"), 404, "NOT_FOUND");
    expectErr(`${name} 追问隐藏问题 → 404`, () => mockComments.create(who, { body: "追问", questionId: qh.id }), 404, "NOT_FOUND");
    expectErr(`${name} 点赞隐藏问题 → 404`, () => mockQuestions.vote(who, qh.id, true), 404, "NOT_FOUND");
    expectErr(`${name} 读取隐藏问题的回答列表 → 404`, () => mockAnswers.list(who, qh.id), 404, "NOT_FOUND");
    expectErr(`${name} 读取隐藏问题的追问列表 → 404`, () => mockComments.list(who, qh.id), 404, "NOT_FOUND");
  }
  check("其他学生的问题列表不含隐藏问题", !ids(mockQuestions.list(zhang, { courseId: "c-ds" })).includes(qh.id));
  check("作者与老师的列表含隐藏问题", ids(mockQuestions.list(li, { courseId: "c-ds" })).includes(qh.id) && ids(mockQuestions.list(zhao, { courseId: "c-ds" })).includes(qh.id));
  check("作者可打开隐藏问题并回答（作者可操作）", mockQuestions.detail(li, qh.id).data.id === qh.id && !!mockAnswers.create(li, qh.id, "补充").data.id);
  check("老师可打开、回答隐藏问题", mockQuestions.detail(zhao, qh.id).data.id === qh.id && !!mockAnswers.create(zhao, qh.id, "老师回答").data.id);
  mockModeration.hide(wang, qh.id, true);
  check("重复 hide 问题幂等", db.questions.find((q) => q.id === qh.id)!.status === "hidden");
  // 取消隐藏时还原隐藏前的状态
  const qs = db.questions.find((q) => q.id === "q-002")!;
  const prev = qs.status;
  qs.status = "closed";
  mockModeration.hide(wang, "q-002", true);
  mockModeration.hide(wang, "q-002", false);
  check("取消隐藏还原隐藏前状态（closed）", qs.status === "closed");
  qs.status = prev;
  mockModeration.hide(wang, qh.id, false);
  check("取消隐藏后其他学生又能打开", mockQuestions.detail(zhang, qh.id).data.id === qh.id);
}

console.log("\n— 已软删的问题（第 9 条第 5、2 点，第 10 条）—");
const qd = mockQuestions.create(li, { title: "软删测试问题", body: "正文", courseId: "c-ds" }).data;
{
  mockModeration.softDelete(wang, qd.id);
  const dq = db.questions.find((q) => q.id === qd.id)!;
  check("软删成功，带 deletedAt", !!dq.deletedAt);
  expectErr("学生打开已软删问题 → 404", () => mockQuestions.detail(chen, qd.id), 404, "NOT_FOUND");
  expectErr("作者打开已软删问题 → 404", () => mockQuestions.detail(li, qd.id), 404, "NOT_FOUND");
  expectErr("非本课成员打开已软删问题 → 404", () => mockQuestions.detail(liu, qd.id), 404, "NOT_FOUND");
  const td = mockQuestions.detail(wang, qd.id).data;
  check("本课老师可通过详情打开已软删问题，带 deletedAt 与正文", !!td.deletedAt && td.body === "正文");
  check("默认问题列表不含软删问题（老师也不含）", !ids(mockQuestions.list(wang, { courseId: "c-ds" })).includes(qd.id));
  check("includeDeleted 问题列表（老师）含软删问题且带 deletedAt", !!mockQuestions.list(wang, { courseId: "c-ds", includeDeleted: true }).data.find((q) => q.id === qd.id)?.deletedAt);
  for (const [name, fn] of [
    ["老师回答", () => mockAnswers.create(wang, qd.id, "回答")],
    ["老师追问", () => mockComments.create(wang, { body: "追问", questionId: qd.id })],
    ["学生回答", () => mockAnswers.create(zhang, qd.id, "回答")],
    ["学生点赞", () => mockQuestions.vote(zhang, qd.id, true)],
    ["老师置顶", () => mockModeration.pin(wang, qd.id, true)],
    ["老师隐藏", () => mockModeration.hide(wang, qd.id, true)],
    ["老师取消隐藏", () => mockModeration.hide(wang, qd.id, false)],
    ["老师再次软删", () => mockModeration.softDelete(wang, qd.id)],
    ["作者编辑", () => mockModeration.updateQuestion(li, qd.id, { body: "改" })],
    ["老师采纳", () => mockAnswers.accept(wang, qd.id, null)],
  ] as [string, () => unknown][]) {
    expectErr(`已软删问题：${name} → 404`, fn, 404, "NOT_FOUND");
  }
  expectErr("学生恢复已软删问题 → 403", () => mockModeration.restore(zhang, qd.id), 403, "FORBIDDEN");
  expectErr("非本课成员恢复 → 404", () => mockModeration.restore(liu, qd.id), 404, "NOT_FOUND");
  check("老师读取已软删问题的回答/追问列表可用（includeDeleted）", Array.isArray(mockAnswers.list(wang, qd.id, "createdAt", { includeDeleted: true }).data) && Array.isArray(mockComments.list(wang, qd.id, undefined, { includeDeleted: true }).data));
  mockModeration.restore(wang, qd.id);
  check("老师恢复：deletedAt 清空，学生又能打开", dq.deletedAt === null && mockQuestions.detail(chen, qd.id).data.id === qd.id);
  check("对未软删的问题再 restore 幂等", mockModeration.restore(wang, qd.id).data.deletedAt === null);

  // 隐藏与软删互相独立：teacher restore 只清软删，unhide 只清隐藏；后台 restore 一次清除两者
  mockModeration.hide(wang, qd.id, true);
  mockModeration.softDelete(wang, qd.id);
  mockModeration.restore(wang, qd.id);
  check("老师 restore 只清软删，隐藏仍在", dq.deletedAt === null && dq.status === "hidden");
  mockModeration.softDelete(wang, qd.id);
  check("软删状态下 unhide 返回 404（写操作）", (() => { try { mockModeration.hide(wang, qd.id, false); return false; } catch (e) { return (e as MockApiError).status === 404; } })());
  mockModeration.restore(wang, qd.id);
  mockModeration.hide(wang, qd.id, false);
  check("unhide 只清隐藏", dq.status !== "hidden" && dq.deletedAt === null);
  mockModeration.hide(wang, qd.id, true);
  mockModeration.softDelete(wang, qd.id);
  mockModeration.restore(admin, qd.id);
  check("后台 restore 一次清除隐藏与软删", dq.deletedAt === null && dq.status !== "hidden");
}

console.log("\n— 归档课程 409 INVALID_STATE —");
const archivedQ = { ...structuredClone(q1), id: "q-arch-test", courseId: "c-os", acceptedAnswerId: null, hasAcceptedAnswer: false } as Question;
db.questions.push(archivedQ);
const archivedA = { ...structuredClone(a2), id: "a-arch-test", questionId: archivedQ.id, hiddenAt: null, deletedAt: null } as Answer;
db.answers.push(archivedA);
const archivedC = { id: "cm-arch-test", author: li && { ...structuredClone(db.comments[0].author!) }, questionId: archivedQ.id, answerId: archivedA.id, parentId: null, body: "x", createdAt: new Date().toISOString() } as Comment;
db.comments.push(archivedC);
expectErr("归档课程 hideAnswer → 409", () => mockModeration.hideAnswer(wang, archivedA.id, true), 409, "INVALID_STATE");
expectErr("归档课程 unhideAnswer → 409", () => mockModeration.hideAnswer(wang, archivedA.id, false), 409, "INVALID_STATE");
expectErr("归档课程 restoreAnswer → 409", () => mockModeration.restoreAnswer(wang, archivedA.id), 409, "INVALID_STATE");
expectErr("归档课程 hideComment → 409", () => mockModeration.hideComment(wang, archivedC.id, true), 409, "INVALID_STATE");
expectErr("归档课程 unhideComment → 409", () => mockModeration.hideComment(wang, archivedC.id, false), 409, "INVALID_STATE");
expectErr("归档课程 restoreComment → 409", () => mockModeration.restoreComment(wang, archivedC.id), 409, "INVALID_STATE");

console.log(`\n${passed}/${passed + failed} 通过`);
if (failed) {
  console.error(`${failed} 项失败`);
  process.exit(1);
}
console.log("All moderation checks passed");
