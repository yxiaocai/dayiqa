/**
 * QA-only verification for batch02 (DEF-006–009 + hidden mixed status).
 * Not product source. Run from the package dir:
 *   node --import ./scripts/markdown-check-register.mjs ../qa-scripts/verify-batch02-defs.ts
 */
import { db, getUser } from "@/mocks/store";
import {
  MockApiError,
  mockAnswers,
  mockComments,
  mockMembers,
  mockModeration,
  mockNotifications,
  mockQuestions,
} from "@/mocks/handlers";

let failed = 0;
let passed = 0;
function check(name: string, ok: boolean, detail = "") {
  if (ok) {
    passed += 1;
    console.log(`PASS  ${name}`);
  } else {
    failed += 1;
    console.log(`FAIL  ${name}${detail ? " " + detail : ""}`);
  }
}
function user(id: string) {
  const u = getUser(id);
  if (!u) throw new Error(`seed user ${id} missing`);
  return u;
}
function caught(fn: () => unknown): { status?: number; code?: string; message?: string } {
  try {
    fn();
    return {};
  } catch (e) {
    const err = e as MockApiError;
    return { status: err.status, code: err.code, message: err.message };
  }
}
function newSlice(before: number) {
  return db.notifications.slice(0, db.notifications.length - before);
}

const wang = user("u-wang"); // teacher ds
const li = user("u-li");
const zhang = user("u-zhang");
const chen = user("u-chen");

console.log("\n— DEF-006 new_comment —");
{
  const q = mockQuestions.create(li, { title: "DEF006 追问通知题至少五字", body: "请看追问通知。", courseId: "c-ds" }).data;
  mockAnswers.create(zhang, q.id, "张的回答。");
  const before = db.notifications.length;
  mockComments.create(chen, { body: "陈在张的回答下追问。", answerId: db.answers.find((a) => a.questionId === q.id && a.author?.id === "u-zhang")!.id });
  const added = newSlice(before);
  const recips = added.filter((n) => n.type === "new_comment").map((n) => db.recipients[n.id]);
  check("写入 new_comment 且通知提问者与回答作者", recips.sort().join(",") === "u-li,u-zhang" && added.filter((n) => n.type === "new_comment").length === 2);
  check("不通知操作者自己", recips.every((id) => id !== "u-chen"));
}

console.log("\n— DEF-008 DELETE 已采纳回答自动取消采纳 —");
{
  const q = mockQuestions.create(li, { title: "DEF008 删除已采纳回答", body: "老师软删应取消采纳。", courseId: "c-ds" }).data;
  const a = mockAnswers.create(zhang, q.id, "将被老师软删的已采纳回答。").data;
  mockAnswers.accept(li, q.id, a.id);
  const authorDel = caught(() => mockAnswers.remove(zhang, a.id));
  check("作者删除已采纳 → 403 ANSWER_LOCKED", authorDel.status === 403 && authorDel.code === "ANSWER_LOCKED", `实际 ${authorDel.status} ${authorDel.code}`);
  const before = db.notifications.length;
  mockAnswers.remove(wang, a.id);
  const rec = db.questions.find((x) => x.id === q.id)!;
  const added = newSlice(before).filter((n) => n.type === "acceptance_revoked" && db.recipients[n.id] === "u-zhang");
  check("老师软删已采纳：取消采纳", rec.acceptedAnswerId == null && rec.hasAcceptedAnswer === false);
  check("原作者收到 acceptance_revoked 且 entityId 为该回答", added.length === 1 && added[0].entityId === a.id);
  check("回答带 deletedAt", !!db.answers.find((x) => x.id === a.id)?.deletedAt);
}

console.log("\n— DEF-009 匿名作者作为采纳操作者，学生 list/markRead 不泄露 —");
{
  const q = mockQuestions.create(zhang, {
    title: "DEF009 匿名提问标题至少五字",
    body: "匿名提问后由作者采纳。",
    courseId: "c-ds",
    isAnonymous: true,
  }).data;
  check("写入后问题标记匿名", q.isAnonymous === true);
  const a = mockAnswers.create(chen, q.id, "陈回答匿名题。").data;
  mockAnswers.accept(zhang, q.id, a.id);
  const listed = mockNotifications.list(chen).data.find((n) => n.type === "answer_accepted" && n.entityId === a.id);
  const listJson = JSON.stringify(listed);
  check("list 存在 answer_accepted 且可点击", !!listed && listed.clickable === true);
  check(
    "list actor 打码为匿名同学字段",
    !!listed && listed.actor?.isAnonymous === true && listed.actor?.id == null && listed.actor?.displayName == null,
  );
  check("list JSON 不含匿名作者 id/姓名/邮箱", !listJson.includes("u-zhang") && !listJson.includes("小张") && !listJson.includes("zhang@example.com"));
  const marked = mockNotifications.markRead(chen, listed!.id).data;
  const readJson = JSON.stringify(marked);
  check(
    "markRead actor 同样打码",
    marked.actor?.isAnonymous === true && marked.actor?.id == null && marked.actor?.displayName == null,
  );
  check("markRead JSON 不含匿名作者 id/姓名/邮箱", !readJson.includes("u-zhang") && !readJson.includes("小张") && !readJson.includes("zhang@example.com"));
}

console.log("\n— 15.9 / api.md §6.3：隐藏问题含 status 的请求，作者/老师 409 —");
{
  const q = mockQuestions.create(li, { title: "隐藏后混合改 status", body: "原文不应被改写。", courseId: "c-ds" }).data;
  const editedBefore = q.editedAt ?? null;
  const bodyBefore = q.body;
  mockModeration.hide(wang, q.id, true);
  const authorMix = caught(() => mockModeration.updateQuestion(li, q.id, { status: "closed", body: "作者混提交不应写入" }));
  check("隐藏期间作者混 body+status → 409 INVALID_STATE", authorMix.status === 409 && authorMix.code === "INVALID_STATE");
  const teacherBody = caught(() => mockModeration.updateQuestion(wang, q.id, { status: "closed", body: "老师混提交不应写入" }));
  check(
    "隐藏期间老师混 body+status → 409 INVALID_STATE（不得先 403）",
    teacherBody.status === 409 && teacherBody.code === "INVALID_STATE",
    `实际 ${teacherBody.status} ${teacherBody.code}`,
  );
  const teacherTitle = caught(() => mockModeration.updateQuestion(wang, q.id, { status: "open", title: "老师混标题不应写入" }));
  check(
    "隐藏期间老师混 title+status → 409 INVALID_STATE（不得先 403）",
    teacherTitle.status === 409 && teacherTitle.code === "INVALID_STATE",
    `实际 ${teacherTitle.status} ${teacherTitle.code}`,
  );
  const rec = db.questions.find((x) => x.id === q.id)!;
  check(
    "混提交后问题仍 hidden，正文/标题/editedAt 不变",
    rec.status === "hidden" && rec.body === bodyBefore && rec.title === "隐藏后混合改 status" && rec.editedAt === editedBefore,
  );
  const other = caught(() => mockModeration.updateQuestion(chen, q.id, { status: "closed", body: "学生不可见" }));
  check("隐藏期间其他学生混提交 → 404", other.status === 404);
}

console.log("\n— DEF-007 member_removed —");
{
  const beforeLeft = db.notifications.length;
  mockMembers.remove(zhang, "c-ds", "u-zhang");
  const afterLeft = newSlice(beforeLeft);
  check("主动退出不写 member_removed", afterLeft.filter((n) => n.type === "member_removed").length === 0);
  const beforeRm = db.notifications.length;
  mockMembers.remove(wang, "c-ds", "u-chen");
  const afterRm = newSlice(beforeRm);
  const n = afterRm.find((x) => x.type === "member_removed");
  check("老师移除学生写入 1 条 member_removed", !!n && db.recipients[n.id] === "u-chen");
  const listed = mockNotifications.list(chen).data.find((x) => x.type === "member_removed");
  check(
    "member_removed list 通用文案不可点击无标题",
    !!listed && listed.clickable === false && listed.payload.message === "你已被移出课程" && !listed.payload.questionTitle,
  );
}


console.log(`\n${passed}/${passed + failed} 通过`);
if (failed) {
  console.error(`${failed} 项失败`);
  process.exit(1);
}
console.log("All QA batch02 targeted checks passed");
