/**
 * 规则 v1.0.7 第 15 条：采纳自己的回答、草稿课程、已关闭问题、软删问题 hide/unhide。
 * 校验 Mock 行为与 errorMessage 文案（不解析服务端 message）。
 *
 * 运行：npm run check:rule15
 */
import { db, getUser } from "@/mocks/store";
import { MockApiError, mockAnswers, mockComments, mockCourses, mockModeration, mockQuestions } from "@/mocks/handlers";
import {
  COURSE_ARCHIVED_NOTICE,
  COURSE_DRAFT_NOTICE,
  ERROR_MESSAGES,
  QUESTION_CLOSED_NOTICE,
  errorMessage,
  invalidStateMessage,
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
