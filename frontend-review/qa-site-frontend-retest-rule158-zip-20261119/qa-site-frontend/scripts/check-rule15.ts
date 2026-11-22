/**
 * 规则 v1.0.7 第 15 条：采纳自己的回答、草稿课程、已关闭问题、软删 hide/unhide、课程状态迁移与关闭/重开问题（15.8）。
 * 校验 Mock 行为与 errorMessage 文案（不解析服务端 message）。
 *
 * 运行：npm run check:rule15
 */
import { db, getUser } from "@/mocks/store";
import { MockApiError, mockAdmin, mockAnswers, mockComments, mockCourses, mockModeration, mockQuestions } from "@/mocks/handlers";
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
  expectErr("隐藏中的问题改 status → 409（规则未规定，避免误取消隐藏）", () => mockModeration.updateQuestion(li, qh.id, { status: "closed" }), 409, "INVALID_STATE");
  check("隐藏问题 status 仍为 hidden", db.questions.find((x) => x.id === qh.id)!.status === "hidden");

  const qd = mockQuestions.create(li, { title: "软删后再改 status", body: "软删测试正文。", courseId: "c-ds" }).data;
  mockModeration.softDelete(wang, qd.id);
  expectErr("已软删问题改 status → 404", () => mockModeration.updateQuestion(li, qd.id, { status: "closed" }), 404, "NOT_FOUND");
  mockModeration.restore(wang, qd.id);

  expectErr("归档课程关闭问题 → 409", () => mockModeration.updateQuestion(wang, "q-003", { status: "closed" }), 409, "INVALID_STATE");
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
