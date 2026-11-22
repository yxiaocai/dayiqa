-- 第三阶段（问答模块）：问题的「隐藏」改用独立列 hidden_at，与回答 / 评论一致。
--
-- 原因：init 迁移把隐藏放在 question_status 枚举里（status = 'hidden'），隐藏时会覆盖 open / answered / closed，
-- 取消隐藏时无法还原（尤其是 closed），且「隐藏中的问题被采纳 / 关闭」会把隐藏状态顶掉。
-- 改为 hidden_at 后，status 只表示 open / answered / closed，隐藏是独立状态（与软删 deleted_at 也互相独立，PRD v1.0.7 第 9 条）。
-- 枚举值 'hidden' 保留（PostgreSQL 删枚举值麻烦），但用 CHECK 禁止再写入；接口层对隐藏的问题仍输出 status = 'hidden'（由 hidden_at 派生）。

ALTER TABLE "questions" ADD COLUMN "hidden_at" TIMESTAMPTZ(3);

-- 迁移历史数据（理论上没有）：旧的 hidden 行转为 hidden_at，并按是否已采纳还原 status
UPDATE "questions"
   SET "hidden_at" = "updated_at",
       "status" = CASE WHEN "accepted_answer_id" IS NOT NULL THEN 'answered'::"question_status" ELSE 'open'::"question_status" END
 WHERE "status" = 'hidden';

ALTER TABLE "questions"
  ADD CONSTRAINT "questions_status_not_hidden" CHECK ("status" <> 'hidden');
