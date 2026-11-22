/**
 * 通知补齐（new_comment、软删回答 acceptance_revoked、读取打码与匿名）与搜索（api.md §12、§14）。
 * 这些是 Mock 与前端契约回归，不是真实联调。
 *
 * 运行：npm run check:notify-search
 */
import { db, getUser } from "@/mocks/store";
import {
  MockApiError,
  mockAdmin,
  mockAnswers,
  mockComments,
  mockMembers,
  mockModeration,
  mockNotifications,
  mockQuestions,
} from "@/mocks/handlers";
import { ERROR_MESSAGES, errorMessage, notificationHref, notificationSummary } from "@/lib/utils";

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
    return null;
  } catch (e) {
    const err = e as MockApiError;
    const ok = err instanceof MockApiError && err.status === status && err.code === code;
    check(name, ok, `实际 ${err.status} ${err.code}`);
    return ok ? err : err;
  }
}
function newNotifs(before: number) {
  return db.notifications.slice(0, db.notifications.length - before);
}

const wang = user("u-wang");
const li = user("u-li");
const zhang = user("u-zhang");
const chen = user("u-chen");
const admin = user("u-admin");

console.log("\n— 采纳隐藏/软删回答：可见 409，不可见优先 404（api.md 第 18 项）—");
{
  const q = mockQuestions.create(li, { title: "用来测隐藏采纳", body: "隐藏后不能再采纳。", courseId: "c-ds" }).data;
  const hiddenAns = mockAnswers.create(zhang, q.id, "这段独特正文HIDDEN-ACCEPT-BODY不应出现在错误里").data;
  mockModeration.hideAnswer(wang, hiddenAns.id, true);
  expectErr("老师采纳可见的隐藏回答 → 409 INVALID_STATE", () => mockAnswers.accept(wang, q.id, hiddenAns.id), 409, "INVALID_STATE");
  const err409 = expectErr("提问者采纳不可见的隐藏回答 → 404（避免泄露）", () => mockAnswers.accept(li, q.id, hiddenAns.id), 404, "NOT_FOUND");
  check(
    "404/409 不携带回答正文",
    !`${(err409 as MockApiError)?.message ?? ""}${(err409 as MockApiError)?.details ?? ""}`.includes("HIDDEN-ACCEPT-BODY"),
  );
  expectErr("其他学生采纳隐藏回答 → 404", () => mockAnswers.accept(chen, q.id, hiddenAns.id), 404, "NOT_FOUND");
  mockModeration.hideAnswer(wang, hiddenAns.id, false);
  const soft = mockAnswers.create(zhang, q.id, "软删后不可见SOFT-DEL-BODY").data;
  mockAnswers.remove(wang, soft.id);
  expectErr("老师采纳可见的软删回答 → 409 INVALID_STATE", () => mockAnswers.accept(wang, q.id, soft.id), 409, "INVALID_STATE");
  expectErr("提问者采纳不可见的软删回答 → 404", () => mockAnswers.accept(li, q.id, soft.id), 404, "NOT_FOUND");
  expectErr("其他学生采纳软删回答 → 404", () => mockAnswers.accept(chen, q.id, soft.id), 404, "NOT_FOUND");
}

console.log("\n— DELETE /answers/:id 软删、计数、取消采纳与通知 —");
{
  const q = mockQuestions.create(li, { title: "用来测删除回答", body: "删除回答应软删并改计数。", courseId: "c-ds" }).data;
  const a1 = mockAnswers.create(zhang, q.id, "张可自行删除的未采纳回答。").data;
  const a2 = mockAnswers.create(chen, q.id, "陈的回答将被老师采纳后再删。").data;
  check("创建后回答计数为 2", mockQuestions.detail(li, q.id).data.answerCount === 2);
  mockAnswers.remove(zhang, a1.id);
  check("作者删除未采纳回答后计数减一", mockQuestions.detail(li, q.id).data.answerCount === 1 && !!db.answers.find((x) => x.id === a1.id)?.deletedAt);
  check("默认列表不再出现已软删回答", mockAnswers.list(li, q.id).data.every((a) => a.id !== a1.id));
  check("老师 includeDeleted 可见软删回答", mockAnswers.list(wang, q.id, "createdAt", { includeDeleted: true }).data.some((a) => a.id === a1.id && a.deletedAt));
  mockAnswers.accept(li, q.id, a2.id);
  expectErr("作者删除已采纳回答 → 403 ANSWER_LOCKED", () => mockAnswers.remove(chen, a2.id), 403, "ANSWER_LOCKED");
  check("锁定后仍保持采纳", mockQuestions.detail(li, q.id).data.acceptedAnswerId === a2.id);
  check("errorMessage(ANSWER_LOCKED) 不解析服务端 message", errorMessage(new MockApiError(403, "ANSWER_LOCKED", "server-ignore")) === ERROR_MESSAGES.ANSWER_LOCKED);
  const before = db.notifications.length;
  mockAnswers.remove(wang, a2.id);
  const after = newNotifs(before);
  const revoked = after.filter((n) => n.type === "acceptance_revoked" && db.recipients[n.id] === "u-chen");
  check("老师删除已采纳回答：自动取消采纳并给原作者 acceptance_revoked，entityId 为该回答", revoked.length === 1 && revoked[0].entityId === a2.id);
  check("老师删除后问题不再处于已采纳", !mockQuestions.detail(li, q.id).data.hasAcceptedAnswer && mockQuestions.detail(li, q.id).data.acceptedAnswerId == null);
  check("删除后计数再减一", mockQuestions.detail(li, q.id).data.answerCount === 0);
  const mid = db.notifications.length;
  mockAnswers.remove(wang, a2.id);
  check("重复软删幂等，不重复发通知、计数不变", db.notifications.length === mid && mockQuestions.detail(li, q.id).data.answerCount === 0);
  expectErr("其他学生删除他人回答 → 403", () => mockAnswers.remove(zhang, mockAnswers.create(chen, q.id, "不能被张删。").data.id), 403, "FORBIDDEN");
  expectErr("非本课成员删除 → 404", () => mockAnswers.remove(admin, a2.id), 404, "NOT_FOUND");
  expectErr("归档课程删除回答 → 409", () => mockAnswers.remove(wang, "a-003"), 409, "INVALID_STATE");
}

console.log("\n— 改采 entityId：acceptance_changed 指原回答，answer_accepted 指新回答 —");
{
  const q = mockQuestions.create(li, { title: "用来断言 entityId", body: "原回答与新回答要分开指向。", courseId: "c-ds" }).data;
  const prev = mockAnswers.create(zhang, q.id, "原回答。").data;
  const next = mockAnswers.create(chen, q.id, "新回答。").data;
  mockAnswers.accept(li, q.id, prev.id);
  const before = db.notifications.length;
  mockAnswers.accept(li, q.id, next.id);
  const after = newNotifs(before);
  const accepted = after.find((n) => n.type === "answer_accepted");
  const changed = after.find((n) => n.type === "acceptance_changed");
  check("answer_accepted.entityId 为新回答", accepted?.entityId === next.id && db.recipients[accepted.id] === "u-chen");
  check("acceptance_changed.entityId 为原回答", changed?.entityId === prev.id && db.recipients[changed.id] === "u-zhang");
}

console.log("\n— new_comment 接收人、去重、不通知自己 —");
{
  const q = mockQuestions.create(li, { title: "用来测追问通知", body: "请看接收人规则。", courseId: "c-ds" }).data;
  mockAnswers.create(zhang, q.id, "张的回答。");
  mockAnswers.create(chen, q.id, "陈的回答。");
  const beforeQ = db.notifications.length;
  const c1 = mockComments.create(wang, { body: "老师在问题上追问。", questionId: q.id }).data;
  const afterQ = newNotifs(beforeQ);
  const recipsQ = afterQ.filter((n) => n.type === "new_comment" && n.entityId === c1.id).map((n) => db.recipients[n.id]).sort();
  check("问题上追问：通知全部未软删回答作者和提问者，不通知自己", recipsQ.join(",") === "u-chen,u-li,u-zhang");
  check("同一人只一条", recipsQ.length === new Set(recipsQ).size);
  const beforeA = db.notifications.length;
  const aChen = mockAnswers.list(li, q.id).data.find((a) => a.author?.id === "u-chen")!;
  const c2 = mockComments.create(zhang, { body: "张在陈的回答下追问。", answerId: aChen.id }).data;
  const afterA = newNotifs(beforeA).filter((n) => n.type === "new_comment" && n.entityId === c2.id);
  const recipsA = afterA.map((n) => db.recipients[n.id]).sort();
  check("回答下追问：通知该回答作者和提问者，不通知自己、不群发老师", recipsA.join(",") === "u-chen,u-li");
  const beforeSelf = db.notifications.length;
  const c3 = mockComments.create(li, { body: "提问者自己追问。", questionId: q.id }).data;
  const recipsSelf = newNotifs(beforeSelf).filter((n) => n.type === "new_comment" && n.entityId === c3.id).map((n) => db.recipients[n.id]).sort();
  check("提问者追问自己的问题：只通知回答作者，不通知自己", recipsSelf.join(",") === "u-chen,u-zhang");
}

console.log("\n— 退课/被移出与隐藏/软删的通知打码，list 与 markRead 一致 —");
{
  const q = mockQuestions.create(li, { title: "打码用的问题标题", body: "不应在离开后出现。", courseId: "c-ds" }).data;
  const a = mockAnswers.create(zhang, q.id, "打码用的回答。").data;
  mockAnswers.accept(li, q.id, a.id);
  const listed = mockNotifications.list(zhang).data.find((n) => n.type === "answer_accepted" && n.entityId === a.id);
  check("在籍时可点击并显示标题", !!listed && listed.clickable === true && listed.payload.questionTitle === "打码用的问题标题");
  mockMembers.remove(zhang, "c-ds", "u-zhang");
  const afterLeave = mockNotifications.list(zhang).data.find((n) => n.entityId === a.id && n.type === "answer_accepted");
  const markedLeave = afterLeave ? mockNotifications.markRead(zhang, afterLeave.id).data : undefined;
  check("主动退出后旧通知打码为不可访问且不可点击", !!afterLeave && afterLeave.clickable === false && !afterLeave.payload.questionTitle && afterLeave.payload.message === "该内容已不可访问" && notificationHref(afterLeave) === undefined);
  check("list 与 markRead 打码一致（退出）", !!markedLeave && markedLeave.clickable === false && markedLeave.payload.message === afterLeave!.payload.message && !markedLeave.payload.questionTitle);
  // 恢复张以便后续；主动退出需邀请码，这里直接清 removalKind
  const row = db.memberships.find((m) => m.userId === "u-zhang" && m.courseId === "c-ds");
  if (row) {
    row.removalKind = null;
    row.deletedAt = null;
  }

  const q2 = mockQuestions.create(li, { title: "被移出后应打码的标题", body: "移出文案不同。", courseId: "c-ds" }).data;
  const a2 = mockAnswers.create(chen, q2.id, "陈的回答。").data;
  mockAnswers.accept(li, q2.id, a2.id);
  const beforeRm = db.notifications.length;
  mockMembers.remove(wang, "c-ds", "u-chen");
  const removedN = newNotifs(beforeRm).filter((n) => n.type === "member_removed" && db.recipients[n.id] === "u-chen");
  check("被老师移出时写入 1 条 member_removed，主动退出路径不在此断言", removedN.length === 1);
  const listedRm = mockNotifications.list(chen).data;
  const memberN = listedRm.find((n) => n.type === "member_removed");
  const oldN = listedRm.find((n) => n.entityId === a2.id && n.type === "answer_accepted");
  check("member_removed 自始通用文案、不可点击、无问题标题", !!memberN && memberN.clickable === false && memberN.payload.message === "你已被移出课程" && !memberN.payload.questionTitle && notificationSummary(memberN) === "你已被移出课程");
  check("被移出后旧通知文案为「你已被移出课程」且不可点击", !!oldN && oldN.clickable === false && oldN.payload.message === "你已被移出课程" && !oldN.payload.questionTitle);
  const markedRm = oldN ? mockNotifications.markRead(chen, oldN.id).data : undefined;
  check("list 与 markRead 打码一致（被移出）", !!markedRm && markedRm.payload.message === "你已被移出课程" && markedRm.clickable === false);
  mockMembers.restore(wang, "c-ds", "u-chen");

  const q3 = mockQuestions.create(wang, { title: "软删问题后打码", body: "作者也不可见。", courseId: "c-ds" }).data;
  const a3 = mockAnswers.create(zhang, q3.id, "随后问题被软删。").data;
  mockAnswers.accept(wang, q3.id, a3.id);
  mockModeration.softDelete(wang, q3.id);
  const authorView = mockNotifications.list(zhang).data.find((n) => n.entityId === a3.id && n.type === "answer_accepted");
  const teacherView = mockNotifications.list(wang).data.find((n) => n.entityId === a3.id && n.type === "new_answer");
  check("问题软删后回答作者的通知打码（作者对学生前台不可见）", !!authorView && authorView.clickable === false && authorView.payload.message === "该内容已不可访问");
  check("问题软删后本课老师通知仍可点击并保留标题", !!teacherView && teacherView.clickable === true && teacherView.payload.questionTitle === "软删问题后打码");
}

console.log("\n— 学生侧匿名作者不得泄露 id/姓名 —");
{
  const detail = mockQuestions.detail(chen, "q-004");
  const raw = JSON.stringify(detail);
  check("其他学生看匿名问题详情：作者打码", detail.data.isAnonymous && detail.data.author?.isAnonymous === true && detail.data.author?.id == null && detail.data.author?.displayName == null);
  check("详情 JSON 不含匿名作者 id/姓名/邮箱", !raw.includes("u-zhang") && !raw.includes("小张") && !raw.includes("zhang@example.com"));
  const teacherDetail = mockQuestions.detail(wang, "q-004");
  check("本课老师前台可见匿名提问真名", teacherDetail.data.author?.id === "u-zhang" && teacherDetail.data.author?.displayName === "小张");
  const selfDetail = mockQuestions.detail(zhang, "q-004");
  check("作者本人可见自己的匿名提问并带标记", selfDetail.data.isAnonymous && selfDetail.data.author?.id === "u-zhang");
  const search = mockQuestions.search(chen, { q: "Clock" });
  const hit = search.data.find((x) => x.id === "q-004");
  const searchRaw = JSON.stringify(search);
  check("学生搜索匿名题不泄露作者，且不含 body", !!hit && hit.author?.isAnonymous === true && hit.author?.id == null && !("body" in hit) && !searchRaw.includes("u-zhang") && !searchRaw.includes("小张"));

  // DEF-009 精确路径：匿名提问作者作为采纳操作者，学生接收人 list/markRead 不得返回真实 id/姓名
  const qAnon = mockQuestions.create(zhang, { title: "匿名作者将作为采纳操作者", body: "供通知 actor 打码断言。", courseId: "c-ds", isAnonymous: true }).data;
  const aAnon = mockAnswers.create(chen, qAnon.id, "陈回答了匿名问题。").data;
  mockAnswers.accept(zhang, qAnon.id, aAnon.id);
  const listedN = mockNotifications.list(chen).data.find((n) => n.type === "answer_accepted" && n.entityId === aAnon.id);
  const markedN = listedN ? mockNotifications.markRead(chen, listedN.id).data : undefined;
  const listRawN = JSON.stringify(listedN);
  const markRawN = JSON.stringify(markedN);
  check("匿名作者采纳后，学生 list 的 actor 打码且 JSON 不含 id/姓名/邮箱", !!listedN && listedN.actor?.isAnonymous === true && listedN.actor?.id == null && listedN.actor?.displayName == null && !listRawN.includes("u-zhang") && !listRawN.includes("小张") && !listRawN.includes("zhang@example.com"));
  check("匿名作者采纳后，markRead 与 list 一致且不泄露", !!markedN && markedN.actor?.isAnonymous === true && markedN.actor?.id == null && !markRawN.includes("u-zhang") && !markRawN.includes("小张"));
}

console.log("\n— 搜索范围、过滤、分页、参数与错误（api.md §14）—");
{
  expectErr("空关键词 → 400 INVALID_STATE", () => mockQuestions.search(li, { q: "   " }), 400, "INVALID_STATE");
  expectErr("未加入的 courseId → 404", () => mockQuestions.search(li, { q: "Clock", courseId: "c-os" }), 404, "NOT_FOUND");
  const all = mockQuestions.search(li, { q: "比值审敛" });
  check("不传 courseId 只搜已加入/任教课程", all.data.every((x) => x.courseId === "c-math" || x.courseId === "c-ds"));
  const empty = mockQuestions.search(zhang, { q: "这个关键词绝对不会命中XYZ123" });
  check("无结果返回空列表且 total=0", empty.data.length === 0 && (empty.meta?.total ?? 0) === 0);
  const qHidden = mockQuestions.create(li, { title: "隐藏后不应被其他学生搜到UNIQUE-HIDE-Q", body: "隐藏搜索过滤。", courseId: "c-ds" }).data;
  mockModeration.hide(wang, qHidden.id, true);
  check("其他学生默认搜索不到他人隐藏问题", mockQuestions.search(zhang, { q: "UNIQUE-HIDE-Q" }).data.every((x) => x.id !== qHidden.id));
  check("作者可搜到自己的隐藏问题", mockQuestions.search(li, { q: "UNIQUE-HIDE-Q" }).data.some((x) => x.id === qHidden.id));
  check("本课老师可搜到隐藏问题，仍不含 body", mockQuestions.search(wang, { q: "UNIQUE-HIDE-Q" }).data.some((x) => x.id === qHidden.id && !("body" in x)));
  const qDel = mockQuestions.create(li, { title: "软删后不进默认搜索UNIQUE-DEL-Q", body: "软删过滤。", courseId: "c-ds" }).data;
  mockModeration.softDelete(wang, qDel.id);
  check("默认搜索不含软删（老师也不含）", mockQuestions.search(wang, { q: "UNIQUE-DEL-Q" }).data.every((x) => x.id !== qDel.id));
  const adminHit = mockAdmin.search(admin, { q: "UNIQUE-HIDE-Q" });
  check("后台搜索可含隐藏且作者真名可见", adminHit.data.some((x) => x.id === qHidden.id && x.author?.id === "u-li"));
  check("后台默认搜索不含软删", mockAdmin.search(admin, { q: "UNIQUE-DEL-Q" }).data.every((x) => x.id !== qDel.id));
  check("后台 includeDeleted 可搜到软删", mockAdmin.search(admin, { q: "UNIQUE-DEL-Q", includeDeleted: true }).data.some((x) => x.id === qDel.id));
  expectErr("非管理员调用后台搜索 → 404", () => mockAdmin.search(wang, { q: "比值" }), 404, "NOT_FOUND");
  const qPct = mockQuestions.create(li, { title: "字面百分号%下划线_反斜杠\\匹配", body: "字面量搜索。", courseId: "c-ds" }).data;
  check("% _ \\ 按字面匹配", mockQuestions.search(li, { q: "%" }).data.some((x) => x.id === qPct.id) && mockQuestions.search(li, { q: "_" }).data.some((x) => x.id === qPct.id));
  const p1 = mockQuestions.search(wang, { q: "的", page: 1, pageSize: 1 });
  const p2 = mockQuestions.search(wang, { q: "的", page: 2, pageSize: 1 });
  check("分页 pageSize=1 时两页不同且 total 覆盖全部", p1.data.length === 1 && p2.data.length === 1 && p1.data[0].id !== p2.data[0].id && (p1.meta?.total ?? 0) > 1);
  const clock = mockQuestions.search(chen, { q: "Clock" }).data.find((x) => x.id === "q-004");
  check("仅标题命中时 snippet 取正文开头且为纯文本", !!clock && typeof clock.snippet === "string" && !clock.snippet.includes("<") && (clock.snippet?.includes("作业要求比较") ?? false));
  const adminFront = mockQuestions.search(admin, { q: "Clock" });
  check("管理员前台搜索越不出未加入课程", adminFront.data.length === 0);
}

console.log(`\n${passed}/${passed + failed} 通过`);
if (failed) {
  console.error(`${failed} 项失败`);
  process.exit(1);
}
console.log("All notify/search checks passed");
