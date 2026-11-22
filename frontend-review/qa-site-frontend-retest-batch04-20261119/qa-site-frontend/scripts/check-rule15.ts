/**
 * 规则 v1.0.7 第 15 条：采纳自己的回答、草稿课程、已关闭问题、软删 hide/unhide、课程状态迁移与关闭/重开问题（15.8），以及采纳通知与隐藏状态权限边界（15.9 裁定）。
 * 校验 Mock 行为与 errorMessage 文案（不解析服务端 message）。
 *
 * 运行：npm run check:rule15
 */
import { db, getUser } from "@/mocks/store";
import { MockApiError, mockAdmin, mockAnswers, mockComments, mockCourses, mockModeration, mockNotifications, mockQuestions } from "@/mocks/handlers";
import {
  COURSE_ARCHIVED_NOTICE,
  COURSE_DRAFT_NOTICE,
  COURSE_STATUS_TRANSITION_NOTICE,
  ERROR_MESSAGES,
  QUESTION_CLOSED_NOTICE,
  allowedCourseStatusOptions,
  errorMessage,
  invalidStateMessage,
  isAllowedCourseStatusTransition,
  notificationHref,
  notificationSummary,
} from "@/lib/utils";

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

const wang = user("u-wang");
const zhao = user("u-zhao");
const li = user("u-li");
const zhang = user("u-zhang");
const admin = user("u-admin");

console.log("\n— errorMessage 文案（不解析 message）—");
check(
  "ERROR_MESSAGES.CANNOT_ACCEPT_OWN_ANSWER",
  ERROR_MESSAGES.CANNOT_ACCEPT_OWN_ANSWER === "不能采纳自己写的回答",
);
check(
  "errorMessage(CANNOT_ACCEPT_OWN_ANSWER) 用本地文案，忽略服务端 message",
  errorMessage(new MockApiError(409, "CANNOT_ACCEPT_OWN_ANSWER", "server-ignore-me")) === "不能采纳自己写的回答",
);
check(
  "errorMessage(INVALID_STATE) 用通用文案，不解析 message",
  errorMessage(new MockApiError(409, "INVALID_STATE", "课程已归档，只读")) === ERROR_MESSAGES.INVALID_STATE,
);
check(
  "调用处传入场景文案时展示该文案（草稿）",
  errorMessage(new MockApiError(409, "INVALID_STATE", "ignore"), COURSE_DRAFT_NOTICE) === COURSE_DRAFT_NOTICE,
);
check(
  "调用处传入场景文案时展示该文案（已关闭）",
  errorMessage(new MockApiError(409, "INVALID_STATE", "ignore"), QUESTION_CLOSED_NOTICE) === QUESTION_CLOSED_NOTICE,
);
check(
  "invalidStateMessage 按课程/问题状态选文案",
  invalidStateMessage({ course: { status: "archived" } }) === COURSE_ARCHIVED_NOTICE &&
    invalidStateMessage({ course: { status: "draft" } }) === COURSE_DRAFT_NOTICE &&
    invalidStateMessage({ question: { status: "closed" } }) === QUESTION_CLOSED_NOTICE &&
    invalidStateMessage({ course: { status: "active" }, question: { status: "open" } }) === ERROR_MESSAGES.INVALID_STATE,
);

console.log("\n— 不能采纳自己写的回答（第 15 条第 2 款）—");
expectErr("提问者不能采纳自己的回答 → 409 CANNOT_ACCEPT_OWN_ANSWER", () => {
  const q = mockQuestions.create(li, { title: "自答不可自采题目", body: "请看正文说明。", courseId: "c-ds" }).data;
  const a = mockAnswers.create(li, q.id, "这是我自己写的回答").data;
  mockAnswers.accept(li, q.id, a.id);
}, 409, "CANNOT_ACCEPT_OWN_ANSWER");
expectErr("老师不能采纳自己写的回答 → 409 CANNOT_ACCEPT_OWN_ANSWER", () => {
  const q = mockQuestions.create(li, { title: "老师自答不可自采", body: "请看正文说明。", courseId: "c-ds" }).data;
  const a = mockAnswers.create(wang, q.id, "这是老师自己写的回答").data;
  mockAnswers.accept(wang, q.id, a.id);
}, 409, "CANNOT_ACCEPT_OWN_ANSWER");
{
  const q = mockQuestions.create(li, { title: "老师可采提问者自答", body: "请看正文说明。", courseId: "c-ds" }).data;
  const a = mockAnswers.create(li, q.id, "提问者自己写的回答").data;
  const res = mockAnswers.accept(wang, q.id, a.id);
  check("老师可以把提问者的自答采为最佳答案", res.data.acceptedAnswerId === a.id && res.data.status === "answered");
  expectErr("共同授课老师也不能采自己写的回答", () => {
    const q2 = mockQuestions.create(li, { title: "共同授课自答", body: "请看正文说明。", courseId: "c-ds" }).data;
    const a2 = mockAnswers.create(zhao, q2.id, "赵老师自己写的回答").data;
    mockAnswers.accept(zhao, q2.id, a2.id);
  }, 409, "CANNOT_ACCEPT_OWN_ANSWER");
}

console.log("\n— 草稿课程不能创建内容（第 15 条第 3 款）—");
const draftCourse = mockCourses.create(wang, { name: "规则15草稿课" }).data;
check("新建课程默认为 draft", draftCourse.status === "draft");
expectErr("草稿课程提问 → 409 INVALID_STATE", () => mockQuestions.create(wang, { title: "草稿课提问标题", body: "草稿课不应允许提问。", courseId: draftCourse.id }), 409, "INVALID_STATE");
// 先发到 active 课再把课程改成 draft，验证回答/追问
{
  const q = mockQuestions.create(li, { title: "稍后改成草稿的课", body: "先在进行中课程提问。", courseId: "c-ds" }).data;
  const cDs = db.courses.find((c) => c.id === "c-ds")!;
  const prev = cDs.status;
  cDs.status = "draft";
  expectErr("草稿课程回答 → 409 INVALID_STATE", () => mockAnswers.create(zhang, q.id, "草稿课不能回答"), 409, "INVALID_STATE");
  expectErr("草稿课程追问 → 409 INVALID_STATE", () => mockComments.create(zhang, { body: "草稿课不能追问", questionId: q.id }), 409, "INVALID_STATE");
  cDs.status = prev;
  check("恢复 active 后可以回答", !!mockAnswers.create(zhang, q.id, "恢复后可以回答").data.id);
}

console.log("\n— 已关闭问题不能回答或追问，但仍可采纳（第 15 条第 4、5 款）—");
{
  const q = mockQuestions.create(li, { title: "关闭后仍可采纳", body: "先回答再关闭。", courseId: "c-ds" }).data;
  const a = mockAnswers.create(zhang, q.id, "关闭前写下的回答").data;
  const rec = db.questions.find((x) => x.id === q.id)!;
  rec.status = "closed";
  expectErr("已关闭问题回答 → 409 INVALID_STATE", () => mockAnswers.create(wang, q.id, "关闭后不能再答"), 409, "INVALID_STATE");
  expectErr("已关闭问题追问 → 409 INVALID_STATE", () => mockComments.create(li, { body: "关闭后不能追问", questionId: q.id }), 409, "INVALID_STATE");
  expectErr("已关闭问题在回答下追问 → 409 INVALID_STATE", () => mockComments.create(li, { body: "关闭后不能追问", questionId: q.id, answerId: a.id }), 409, "INVALID_STATE");
  const accepted = mockAnswers.accept(wang, q.id, a.id);
  check("已关闭问题仍可采纳，状态保持 closed", accepted.data.acceptedAnswerId === a.id && accepted.data.status === "closed" && rec.status === "closed" && rec.hasAcceptedAnswer === true);
  const cleared = mockAnswers.accept(wang, q.id, null);
  check("已关闭问题仍可取消采纳，状态保持 closed", cleared.data.acceptedAnswerId === null && cleared.data.status === "closed" && rec.status === "closed" && rec.hasAcceptedAnswer === false);
}

console.log("\n— 已软删问题 hide/unhide 返回 404；回答和追问对软删项幂等 200（第 15 条第 1 款）—");
{
  const q = mockQuestions.create(li, { title: "软删后 hide 应 404", body: "用于规则 15.1。", courseId: "c-ds" }).data;
  const a = mockAnswers.create(zhang, q.id, "即将被软删的回答").data;
  const c = mockComments.create(li, { body: "即将被软删的追问", questionId: q.id }).data;
  mockModeration.softDelete(wang, q.id);
  expectErr("已软删的问题 hide → 404 NOT_FOUND", () => mockModeration.hide(wang, q.id, true), 404, "NOT_FOUND");
  expectErr("已软删的问题 unhide → 404 NOT_FOUND", () => mockModeration.hide(wang, q.id, false), 404, "NOT_FOUND");
  mockModeration.restore(wang, q.id);
  const ans = db.answers.find((x) => x.id === a.id)!;
  ans.deletedAt = new Date().toISOString();
  const hidA = mockModeration.hideAnswer(wang, a.id, true);
  check("已软删回答 hide 幂等 200，只写 hiddenAt", hidA.data.hiddenAt != null && hidA.data.deletedAt != null);
  const hidA2 = mockModeration.hideAnswer(wang, a.id, true);
  check("已软删回答再次 hide 仍 200，hiddenAt 不变", hidA2.data.hiddenAt === hidA.data.hiddenAt && hidA2.data.deletedAt != null);
  const unhidA = mockModeration.hideAnswer(wang, a.id, false);
  check("已软删回答 unhide 幂等 200，软删仍在", unhidA.data.hiddenAt === null && unhidA.data.deletedAt != null);
  const cm = db.comments.find((x) => x.id === c.id)!;
  cm.deletedAt = new Date().toISOString();
  const hidC = mockModeration.hideComment(wang, c.id, true);
  check("已软删追问 hide 幂等 200，只写 hiddenAt", hidC.data.hiddenAt != null && hidC.data.deletedAt != null);
  const hidC2 = mockModeration.hideComment(wang, c.id, true);
  check("已软删追问再次 hide 仍 200", hidC2.data.hiddenAt === hidC.data.hiddenAt && hidC2.data.deletedAt != null);
  const unhidC = mockModeration.hideComment(wang, c.id, false);
  check("已软删追问 unhide 幂等 200，软删仍在", unhidC.data.hiddenAt === null && unhidC.data.deletedAt != null);
}


console.log("\n— 规则 15.8：课程状态迁移（禁止改回 draft）—");
check("合法迁移：draft→active、active→archived、archived→active", isAllowedCourseStatusTransition("draft", "active") && isAllowedCourseStatusTransition("active", "archived") && isAllowedCourseStatusTransition("archived", "active"));
check("同状态 active→active 不算迁移", isAllowedCourseStatusTransition("active", "active") && isAllowedCourseStatusTransition("draft", "draft"));
check("非法：改回 draft、draft→archived", !isAllowedCourseStatusTransition("active", "draft") && !isAllowedCourseStatusTransition("archived", "draft") && !isAllowedCourseStatusTransition("draft", "archived"));
check("状态下拉不提供非法选项", allowedCourseStatusOptions("draft").join(",") === "draft,active" && allowedCourseStatusOptions("active").join(",") === "active,archived" && allowedCourseStatusOptions("archived").join(",") === "archived,active");
check(
  "errorMessage(INVALID_STATE) 调用处可传入状态迁移文案，不解析 message",
  errorMessage(new MockApiError(409, "INVALID_STATE", "ignore"), COURSE_STATUS_TRANSITION_NOTICE) === COURSE_STATUS_TRANSITION_NOTICE,
);

{
  const draft = mockCourses.create(wang, { name: "规则15.8状态迁移课" }).data;
  check("新建课为 draft", draft.status === "draft");
  expectErr("draft→archived → 409 INVALID_STATE", () => mockCourses.update(wang, draft.id, { status: "archived" }), 409, "INVALID_STATE");
  check("非法迁移后仍为 draft", db.courses.find((c) => c.id === draft.id)!.status === "draft");
  check("draft→draft 不算迁移，200", mockCourses.update(wang, draft.id, { status: "draft" }).data.status === "draft");
  check("draft→active 成功", mockCourses.update(wang, draft.id, { status: "active" }).data.status === "active");
  expectErr("active→draft → 409 INVALID_STATE", () => mockCourses.update(wang, draft.id, { status: "draft" }), 409, "INVALID_STATE");
  check("active→active 成功", mockCourses.update(wang, draft.id, { status: "active", name: "规则15.8状态迁移课" }).data.status === "active");
  check("active→archived 成功", mockCourses.update(wang, draft.id, { status: "archived" }).data.status === "archived");
  expectErr("归档后改名称 → 409", () => mockCourses.update(wang, draft.id, { name: "不能改名" }), 409, "INVALID_STATE");
  expectErr("归档后 status: archived 重复提交 → 409", () => mockCourses.update(wang, draft.id, { status: "archived" }), 409, "INVALID_STATE");
  expectErr("归档后 status: active 同时带 name → 409", () => mockCourses.update(wang, draft.id, { status: "active", name: "顺手改名" }), 409, "INVALID_STATE");
  expectErr("archived→draft → 409", () => mockCourses.update(wang, draft.id, { status: "draft" }), 409, "INVALID_STATE");
  check("归档后数据未变", db.courses.find((c) => c.id === draft.id)!.status === "archived" && db.courses.find((c) => c.id === draft.id)!.name === "规则15.8状态迁移课");
  check("归档后单独 status: active 取消归档成功", mockCourses.update(wang, draft.id, { status: "active" }).data.status === "active");

  const adminCourse = mockAdmin.createCourse(admin, { name: "后台15.8状态课", ownerId: "u-wang" }).data;
  check("后台新建亦为 draft", adminCourse.status === "draft");
  expectErr("后台 draft→archived → 409", () => mockAdmin.updateCourse(admin, adminCourse.id, { status: "archived" }), 409, "INVALID_STATE");
  check("后台 draft→active 成功", mockAdmin.updateCourse(admin, adminCourse.id, { status: "active" }).data.status === "active");
  expectErr("后台 active→draft → 409", () => mockAdmin.updateCourse(admin, adminCourse.id, { status: "draft" }), 409, "INVALID_STATE");
  check("后台 active→archived 成功", mockAdmin.updateCourse(admin, adminCourse.id, { status: "archived" }).data.status === "archived");
  expectErr("后台归档后带 name 取消归档 → 409", () => mockAdmin.updateCourse(admin, adminCourse.id, { status: "active", name: "也不行" }), 409, "INVALID_STATE");
  check("后台单独取消归档成功", mockAdmin.updateCourse(admin, adminCourse.id, { status: "active" }).data.status === "active");
}

console.log("\n— 规则 15.8：关闭 / 重新打开问题 PATCH status —");
{
  const q = mockQuestions.create(li, { title: "用于关闭和重开", body: "先写回答再关闭。", courseId: "c-ds" }).data;
  const a = mockAnswers.create(zhang, q.id, "关闭前的回答").data;
  const editedBefore = q.editedAt;
  const closed = mockModeration.updateQuestion(li, q.id, { status: "closed" });
  check("作者关闭：status=closed，不写 editedAt", closed.data.status === "closed" && closed.data.editedAt === editedBefore);
  expectErr("已关闭后再回答 → 409", () => mockAnswers.create(wang, q.id, "关闭后不能答"), 409, "INVALID_STATE");
  const accepted = mockAnswers.accept(wang, q.id, a.id);
  check("关闭后仍可采纳，状态保持 closed", accepted.data.acceptedAnswerId === a.id && accepted.data.status === "closed");
  const reopened = mockModeration.updateQuestion(li, q.id, { status: "open" });
  check("有被采纳回答时重开落为 answered", reopened.data.status === "answered" && reopened.data.acceptedAnswerId === a.id && reopened.data.editedAt === editedBefore);
  check("老师可再次只改 status 关闭", mockModeration.updateQuestion(wang, q.id, { status: "closed" }).data.status === "closed");
  expectErr("老师同时改正文和 status → 403", () => mockModeration.updateQuestion(wang, q.id, { status: "open", body: "老师改写" }), 403, "FORBIDDEN");
  check("被 403 后正文与状态都未变", db.questions.find((x) => x.id === q.id)!.status === "closed" && db.questions.find((x) => x.id === q.id)!.body === "先写回答再关闭。");
  const titleBeforeMix = db.questions.find((x) => x.id === q.id)!.title;
  expectErr("老师混提交 title+status → 403（规则 15.10）", () => mockModeration.updateQuestion(wang, q.id, { status: "open", title: "老师不应写入的标题至少五字" }), 403, "FORBIDDEN");
  check("被 title+status 403 后标题与状态都未变", db.questions.find((x) => x.id === q.id)!.status === "closed" && db.questions.find((x) => x.id === q.id)!.title === titleBeforeMix);
  const authorBoth = mockModeration.updateQuestion(li, q.id, { status: "open", body: "作者改正文并重开" });
  check("作者可同时改正文和重开，并写入 editedAt；有采纳则 answered", authorBoth.data.status === "answered" && authorBoth.data.body === "作者改正文并重开" && !!authorBoth.data.editedAt);
  mockAnswers.accept(wang, q.id, null);
  mockModeration.updateQuestion(li, q.id, { status: "closed" });
  const reopenedOpen = mockModeration.updateQuestion(zhao, q.id, { status: "open" });
  check("无被采纳回答时重开落为 open", reopenedOpen.data.status === "open" && !reopenedOpen.data.acceptedAnswerId);
  check("重复关闭幂等", mockModeration.updateQuestion(li, q.id, { status: "closed" }).data.status === "closed" && mockModeration.updateQuestion(li, q.id, { status: "closed" }).data.status === "closed");
  expectErr("非作者学生关闭 → 403", () => mockModeration.updateQuestion(zhang, q.id, { status: "closed" }), 403, "FORBIDDEN");
  expectErr("非法 status 值 → 400", () => mockModeration.updateQuestion(li, q.id, { status: "answered" as "open" }), 400, "VALIDATION_ERROR");

  const qh = mockQuestions.create(li, { title: "隐藏后再改 status", body: "隐藏测试正文。", courseId: "c-ds" }).data;
  mockModeration.hide(wang, qh.id, true);
  expectErr("隐藏期间作者 PATCH status → 409 INVALID_STATE", () => mockModeration.updateQuestion(li, qh.id, { status: "closed" }), 409, "INVALID_STATE");
  expectErr("隐藏期间本课老师 PATCH status → 409 INVALID_STATE", () => mockModeration.updateQuestion(wang, qh.id, { status: "open" }), 409, "INVALID_STATE");
  expectErr("隐藏期间其他学生 PATCH status → 404", () => mockModeration.updateQuestion(zhang, qh.id, { status: "closed" }), 404, "NOT_FOUND");
  expectErr("隐藏期间非本课成员 PATCH status → 404", () => mockModeration.updateQuestion(admin, qh.id, { status: "closed" }), 404, "NOT_FOUND");
  check("隐藏问题对外 status 仍为 hidden", db.questions.find((x) => x.id === qh.id)!.status === "hidden");
  check("隐藏期间作者仍可改正文（规则 9.5 其他写操作不受影响）", mockModeration.updateQuestion(li, qh.id, { body: "隐藏后仍可改题干。" }).data.body === "隐藏后仍可改题干。");
  expectErr("隐藏期间作者同时改正文和 status → 409 INVALID_STATE", () => mockModeration.updateQuestion(li, qh.id, { body: "不应写入的正文", status: "closed" }), 409, "INVALID_STATE");
  expectErr("隐藏期间老师混提交 body+status → 409 INVALID_STATE（15.10 按 15.9，不得先 403）", () => mockModeration.updateQuestion(wang, qh.id, { body: "老师混提交不应写入", status: "closed" }), 409, "INVALID_STATE");
  expectErr("隐藏期间老师混提交 title+status → 409", () => mockModeration.updateQuestion(wang, qh.id, { title: "老师混提交标题至少五字", status: "open" }), 409, "INVALID_STATE");
  check("混入 status 的请求整单不写入，正文仍为隐藏后可改的题干", db.questions.find((x) => x.id === qh.id)!.body === "隐藏后仍可改题干。" && db.questions.find((x) => x.id === qh.id)!.status === "hidden" && db.questions.find((x) => x.id === qh.id)!.title === "隐藏后再改 status");
  check("隐藏期间作者仍可回答", !!mockAnswers.create(li, qh.id, "隐藏后作者仍可回答。").data.id);
  check("隐藏期间老师仍可追问", !!mockComments.create(wang, { body: "隐藏后老师仍可追问。", questionId: qh.id }).data.id);
  check("隐藏期间老师仍可投票", mockQuestions.vote(wang, qh.id, true).data.voted === true);
  expectErr("其他学生回答隐藏问题 → 404（规则 9.5）", () => mockAnswers.create(zhang, qh.id, "这会被老师采纳"), 404, "NOT_FOUND");
  const visibleAns = mockAnswers.create(wang, qh.id, "老师在隐藏问题下的回答。").data;
  check("隐藏期间老师仍可采纳他人回答", mockAnswers.accept(li, qh.id, visibleAns.id).data.acceptedAnswerId === visibleAns.id);
  mockModeration.hide(wang, qh.id, false);
  check("取消隐藏后作者可关闭问题", mockModeration.updateQuestion(li, qh.id, { status: "closed" }).data.status === "closed");

  const qd = mockQuestions.create(li, { title: "软删后再改 status", body: "软删测试正文。", courseId: "c-ds" }).data;
  mockModeration.softDelete(wang, qd.id);
  expectErr("已软删问题改 status → 404", () => mockModeration.updateQuestion(li, qd.id, { status: "closed" }), 404, "NOT_FOUND");
  mockModeration.restore(wang, qd.id);

  expectErr("归档课程关闭问题 → 409", () => mockModeration.updateQuestion(wang, "q-003", { status: "closed" }), 409, "INVALID_STATE");
}


console.log("\n— 采纳通知：acceptance_changed / acceptance_revoked（api.md §10、§12）—");
check("notificationHref 在 clickable=false 时不跳转", notificationHref({ clickable: false, payload: { questionId: "q-001" } }) === undefined);
check("notificationHref 可点击时跳到问题详情", notificationHref({ clickable: true, payload: { questionId: "q-001" } }) === "/q/q-001");
check("notificationSummary 不可点击只用打码文案", notificationSummary({ clickable: false, payload: { questionTitle: "不该出现的标题", message: "该内容已不可访问" } }) === "该内容已不可访问");
check("notificationSummary 可点击用问题标题，不展示摘录", notificationSummary({ clickable: true, type: "acceptance_changed", payload: { questionTitle: "标题", excerpt: "摘录不应出现" } }) === "标题");

{
  const q = mockQuestions.create(li, { title: "用来测采纳通知", body: "请看通知规则。", courseId: "c-ds" }).data;
  const aZhang = mockAnswers.create(zhang, q.id, "张的回答会被先采纳。").data;
  const aChen = mockAnswers.create(user("u-chen"), q.id, "陈的回答稍后被改采。").data;
  const beforeFirst = db.notifications.length;
  mockAnswers.accept(li, q.id, aZhang.id);
  const afterFirst = db.notifications.slice(0, db.notifications.length - beforeFirst);
  const acceptedToZhang = afterFirst.filter((n) => n.type === "answer_accepted" && db.recipients[n.id] === "u-zhang");
  check("首次采纳：新作者收到 1 条 answer_accepted，entity 指向该回答", acceptedToZhang.length === 1 && acceptedToZhang[0].entityType === "answer" && acceptedToZhang[0].entityId === aZhang.id);
  check("首次采纳：操作者本人不收到通知", afterFirst.every((n) => db.recipients[n.id] !== "u-li"));
  check("写入时 payload 不含标题或摘录快照", acceptedToZhang[0].payload.questionTitle === undefined && acceptedToZhang[0].payload.excerpt == null && acceptedToZhang[0].payload.questionId === q.id);

  const mid = db.notifications.length;
  mockAnswers.accept(li, q.id, aZhang.id);
  check("重复采纳同一回答幂等，不重复发通知", db.notifications.length === mid);

  mockAnswers.accept(li, q.id, aChen.id);
  const afterSwitch = db.notifications.slice(0, db.notifications.length - mid);
  const toChen = afterSwitch.filter((n) => n.type === "answer_accepted" && db.recipients[n.id] === "u-chen");
  const toZhangChanged = afterSwitch.filter((n) => n.type === "acceptance_changed" && db.recipients[n.id] === "u-zhang");
  check("改采：新作者收到 answer_accepted", toChen.length === 1 && toChen[0].entityId === aChen.id);
  check("改采：原作者收到 acceptance_changed，entity 指向原回答", toZhangChanged.length === 1 && toZhangChanged[0].entityId === aZhang.id);
  check("改采：原作者不再另收 acceptance_revoked，操作者不收通知", afterSwitch.filter((n) => n.type === "acceptance_revoked").length === 0 && afterSwitch.every((n) => db.recipients[n.id] !== "u-li"));

  const beforeCancel = db.notifications.length;
  mockAnswers.accept(wang, q.id, null);
  const afterCancel = db.notifications.slice(0, db.notifications.length - beforeCancel);
  const revokedToChen = afterCancel.filter((n) => n.type === "acceptance_revoked" && db.recipients[n.id] === "u-chen");
  check("取消采纳：原作者收到 acceptance_revoked", revokedToChen.length === 1 && revokedToChen[0].entityId === aChen.id);
  check("取消采纳：操作者老师不收到通知", afterCancel.every((n) => db.recipients[n.id] !== "u-wang"));
  const beforeIdempotent = db.notifications.length;
  mockAnswers.accept(wang, q.id, null);
  check("本来就没有采纳时再取消，不发通知", db.notifications.length === beforeIdempotent);

  // 老师先采提问者自答，提问者再取消：操作者即原作者，不通知自己
  const qSelf = mockQuestions.create(li, { title: "老师采自答再由作者取消", body: "通知不应发给操作者。", courseId: "c-ds" }).data;
  const selfAns = mockAnswers.create(li, qSelf.id, "提问者自己的回答。").data;
  mockAnswers.accept(wang, qSelf.id, selfAns.id);
  const beforeSelfCancel = db.notifications.length;
  mockAnswers.accept(li, qSelf.id, null);
  check("作者取消自己被老师采纳的自答：不给自己发 acceptance_revoked", db.notifications.slice(0, db.notifications.length - beforeSelfCancel).every((n) => db.recipients[n.id] !== "u-li"));

  const listed = mockNotifications.list(zhang).data.find((n) => n.type === "acceptance_changed" && n.entityId === aZhang.id);
  check("读取时现算标题，excerpt 恒为 null，可点击", !!listed && listed.payload.questionTitle === "用来测采纳通知" && listed.payload.excerpt === null && listed.clickable === true);
  check("可点击通知跳转到问题页", notificationHref(listed!) === `/q/${q.id}` && notificationSummary(listed!) === "用来测采纳通知");

  // 隐藏已采纳回答：被动取消，发给原作者（非操作者）
  const qHide = mockQuestions.create(li, { title: "隐藏已采纳回答的通知", body: "应发 acceptance_revoked。", courseId: "c-ds" }).data;
  const aHide = mockAnswers.create(zhang, qHide.id, "将被隐藏的已采纳回答。").data;
  mockAnswers.accept(li, qHide.id, aHide.id);
  const beforeHide = db.notifications.length;
  mockModeration.hideAnswer(wang, aHide.id, true);
  const afterHide = db.notifications.slice(0, db.notifications.length - beforeHide);
  check("隐藏已采纳回答：原作者收到 acceptance_revoked，操作者不收", afterHide.filter((n) => n.type === "acceptance_revoked" && db.recipients[n.id] === "u-zhang").length === 1 && afterHide.every((n) => db.recipients[n.id] !== "u-wang"));

  const authorView = mockNotifications.list(zhang).data.find((n) => n.entityId === aHide.id && n.type === "acceptance_revoked");
  check("回答作者仍可查看自己被隐藏回答的通知标题", !!authorView && authorView.clickable === true && authorView.payload.questionTitle === "隐藏已采纳回答的通知");

  mockModeration.hide(wang, qHide.id, true);
  const maskedAfterQ = mockNotifications.list(zhang).data.find((n) => n.entityId === aHide.id && n.type === "acceptance_revoked");
  check("问题隐藏后非提问作者的通知打码且不可点击", !!maskedAfterQ && maskedAfterQ.clickable === false && !maskedAfterQ.payload.questionTitle && maskedAfterQ.payload.excerpt === null && maskedAfterQ.payload.message === "该内容已不可访问");
  check("打码通知不生成跳转链接", notificationHref(maskedAfterQ!) === undefined && notificationSummary(maskedAfterQ!) === "该内容已不可访问");
}

console.log("\n— 已归档课程原有逻辑不回退 —");
expectErr("归档课程提问 → 409 INVALID_STATE", () => mockQuestions.create(wang, { title: "归档课不能提问标题", body: "归档后只读。", courseId: "c-os" }), 409, "INVALID_STATE");
expectErr("归档课程回答 → 409 INVALID_STATE", () => mockAnswers.create(wang, "q-003", "归档后不能回答"), 409, "INVALID_STATE");
expectErr("归档课程追问 → 409 INVALID_STATE", () => mockComments.create(wang, { body: "归档后不能追问", questionId: "q-003" }), 409, "INVALID_STATE");

console.log(`\n${passed}/${passed + failed} 通过`);
if (failed) {
  console.error(`${failed} 项失败`);
  process.exit(1);
}
console.log("All rule 15 checks passed");
