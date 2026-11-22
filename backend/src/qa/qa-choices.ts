import { AppException } from '../common/errors/app-exception';

/**
 * 规则表 v1.0.7 第 15 条（问答模块实现裁定，产品经理 2026-11-11）里「规则没写明、由产品经理裁定」的几处行为，
 * 集中放在这里，日后改口径只改这一个文件。
 *
 *  1. 已软删的问题做 hide / unhide → 404（回答、追问仍按第 9 条第 3 款幂等 200）：`QUESTION_HIDE_ON_DELETED_IS_404`
 *  2. 采纳自己写的回答 → 409 CANNOT_ACCEPT_OWN_ANSWER：`cannotAcceptOwn()`
 *  3. 草稿课程下提问 / 回答 / 追问 → 409 INVALID_STATE：`draftCourseError()`
 *  4. 回答已关闭的问题 → 409 INVALID_STATE，追问同理：`closedQuestionError()`
 *  5. 已关闭的问题仍可采纳 / 取消采纳，状态保持 closed：`statusAfterAcceptance()`
 */
export const QUESTION_HIDE_ON_DELETED_IS_404 = true;

export const cannotAcceptOwn = () =>
  new AppException(409, 'CANNOT_ACCEPT_OWN_ANSWER', '不能采纳自己写的回答');

export const draftCourseError = () =>
  new AppException(409, 'INVALID_STATE', '课程未发布（草稿），暂不能提交内容');

export const closedQuestionError = () =>
  new AppException(409, 'INVALID_STATE', '问题已关闭，不能再回答或追问');

/** 采纳 / 取消采纳后的 status：已关闭的问题保持关闭，其余由是否有采纳回答决定 */
export function statusAfterAcceptance(current: string, accepted: boolean): 'open' | 'answered' | 'closed' {
  if (current === 'closed') return 'closed';
  return accepted ? 'answered' : 'open';
}
