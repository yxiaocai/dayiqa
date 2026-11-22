-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "global_role" AS ENUM ('student', 'teacher', 'admin');

-- CreateEnum
CREATE TYPE "course_status" AS ENUM ('draft', 'active', 'archived');

-- CreateEnum
CREATE TYPE "course_role" AS ENUM ('student', 'teacher');

-- CreateEnum
CREATE TYPE "question_status" AS ENUM ('open', 'answered', 'closed', 'hidden');

-- CreateEnum
CREATE TYPE "vote_target_type" AS ENUM ('question', 'answer');

-- CreateEnum
CREATE TYPE "notification_type" AS ENUM ('new_answer', 'new_comment', 'answer_accepted', 'acceptance_changed', 'acceptance_revoked', 'member_removed');

-- CreateEnum
CREATE TYPE "attachment_target_type" AS ENUM ('question', 'answer', 'comment');

-- CreateEnum
CREATE TYPE "attachment_status" AS ENUM ('pending', 'ready', 'attached', 'aborted');

-- CreateEnum
CREATE TYPE "client_type" AS ENUM ('web', 'miniprogram', 'app');

-- CreateEnum
CREATE TYPE "removal_kind" AS ENUM ('left', 'removed');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "email" VARCHAR(255) NOT NULL,
    "password_hash" VARCHAR(255) NOT NULL,
    "display_name" VARCHAR(20) NOT NULL,
    "avatar_url" VARCHAR(512),
    "role" "global_role" NOT NULL DEFAULT 'student',
    "bio" VARCHAR(500),
    "must_change_password" BOOLEAN NOT NULL DEFAULT false,
    "password_changed_at" TIMESTAMPTZ(3),
    "email_verified_at" TIMESTAMPTZ(3),
    "last_login_at" TIMESTAMPTZ(3),
    "wechat_openid" VARCHAR(64),
    "wechat_unionid" VARCHAR(64),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refresh_tokens" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "token_hash" VARCHAR(64) NOT NULL,
    "family_id" UUID NOT NULL,
    "client_type" "client_type" NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "revoked_at" TIMESTAMPTZ(3),
    "revoked_reason" VARCHAR(16),
    "user_agent" VARCHAR(255),
    "ip" INET,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "courses" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" VARCHAR(60) NOT NULL,
    "description" TEXT,
    "term" VARCHAR(32),
    "join_code" VARCHAR(16) NOT NULL,
    "join_code_expires_at" TIMESTAMPTZ(3) NOT NULL,
    "status" "course_status" NOT NULL DEFAULT 'draft',
    "owner_id" UUID NOT NULL,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "courses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "classes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "course_id" UUID NOT NULL,
    "name" VARCHAR(40) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "classes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "course_members" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "course_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "class_id" UUID,
    "role" "course_role" NOT NULL DEFAULT 'student',
    "removal_kind" "removal_kind",
    "joined_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "course_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "questions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "course_id" UUID NOT NULL,
    "class_id" UUID,
    "author_id" UUID NOT NULL,
    "title" VARCHAR(80) NOT NULL,
    "body" TEXT NOT NULL,
    "status" "question_status" NOT NULL DEFAULT 'open',
    "accepted_answer_id" UUID,
    "is_anonymous" BOOLEAN NOT NULL DEFAULT false,
    "pinned_at" TIMESTAMPTZ(3),
    "last_activity_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "edited_at" TIMESTAMPTZ(3),
    "view_count" INTEGER NOT NULL DEFAULT 0,
    "vote_count" INTEGER NOT NULL DEFAULT 0,
    "answer_count" INTEGER NOT NULL DEFAULT 0,
    "comment_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "answers" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "question_id" UUID NOT NULL,
    "author_id" UUID NOT NULL,
    "body" TEXT NOT NULL,
    "is_official" BOOLEAN NOT NULL DEFAULT false,
    "hidden_at" TIMESTAMPTZ(3),
    "vote_count" INTEGER NOT NULL DEFAULT 0,
    "comment_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "answers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "comments" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "author_id" UUID NOT NULL,
    "question_id" UUID,
    "answer_id" UUID,
    "parent_id" UUID,
    "body" TEXT NOT NULL,
    "hidden_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "comments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tags" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "course_id" UUID NOT NULL,
    "name" VARCHAR(40) NOT NULL,
    "slug" VARCHAR(40) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "tags_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "question_tags" (
    "question_id" UUID NOT NULL,
    "tag_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "question_tags_pkey" PRIMARY KEY ("question_id","tag_id")
);

-- CreateTable
CREATE TABLE "votes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "target_type" "vote_target_type" NOT NULL,
    "target_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "votes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "recipient_id" UUID NOT NULL,
    "actor_id" UUID,
    "type" "notification_type" NOT NULL,
    "entity_type" VARCHAR(32),
    "entity_id" UUID,
    "course_id" UUID,
    "payload" JSONB NOT NULL DEFAULT '{}',
    "read_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attachments" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "uploader_id" UUID NOT NULL,
    "course_id" UUID NOT NULL,
    "object_key" VARCHAR(512) NOT NULL,
    "original_name" VARCHAR(255) NOT NULL,
    "mime_type" VARCHAR(127) NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "target_type" "attachment_target_type",
    "target_id" UUID,
    "status" "attachment_status" NOT NULL DEFAULT 'pending',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "attachments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_users_role" ON "users"("role");

-- CreateIndex
CREATE INDEX "idx_users_deleted_at" ON "users"("deleted_at");

-- CreateIndex
CREATE INDEX "idx_users_wechat_openid" ON "users"("wechat_openid");

-- CreateIndex
CREATE INDEX "idx_users_wechat_unionid" ON "users"("wechat_unionid");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "refresh_tokens_token_hash_key" ON "refresh_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "idx_refresh_tokens_user" ON "refresh_tokens"("user_id", "expires_at");

-- CreateIndex
CREATE INDEX "idx_refresh_tokens_user_client" ON "refresh_tokens"("user_id", "client_type");

-- CreateIndex
CREATE INDEX "idx_refresh_tokens_family" ON "refresh_tokens"("family_id");

-- CreateIndex
CREATE INDEX "idx_courses_owner_id" ON "courses"("owner_id");

-- CreateIndex
CREATE INDEX "idx_courses_created_by_id" ON "courses"("created_by_id");

-- CreateIndex
CREATE INDEX "idx_courses_status" ON "courses"("status");

-- CreateIndex
CREATE INDEX "idx_courses_term" ON "courses"("term");

-- CreateIndex
CREATE UNIQUE INDEX "courses_join_code_key" ON "courses"("join_code");

-- CreateIndex
CREATE INDEX "idx_classes_course_id" ON "classes"("course_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_classes_id_course" ON "classes"("id", "course_id");

-- CreateIndex
CREATE UNIQUE INDEX "classes_course_id_name_key" ON "classes"("course_id", "name");

-- CreateIndex
CREATE INDEX "idx_course_members_user_id" ON "course_members"("user_id");

-- CreateIndex
CREATE INDEX "idx_course_members_course_role" ON "course_members"("course_id", "role");

-- CreateIndex
CREATE INDEX "idx_course_members_class_id" ON "course_members"("class_id");

-- CreateIndex
CREATE UNIQUE INDEX "course_members_course_id_user_id_key" ON "course_members"("course_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "questions_accepted_answer_id_key" ON "questions"("accepted_answer_id");

-- CreateIndex
CREATE INDEX "idx_questions_course_created" ON "questions"("course_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_questions_course_status" ON "questions"("course_id", "status");

-- CreateIndex
CREATE INDEX "idx_questions_course_activity" ON "questions"("course_id", "last_activity_at" DESC);

-- CreateIndex
CREATE INDEX "idx_questions_course_pinned" ON "questions"("course_id", "pinned_at");

-- CreateIndex
CREATE INDEX "idx_questions_class_created" ON "questions"("class_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_questions_author_id" ON "questions"("author_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_answers_question_created" ON "answers"("question_id", "created_at");

-- CreateIndex
CREATE INDEX "idx_answers_author_id" ON "answers"("author_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_comments_question_created" ON "comments"("question_id", "created_at");

-- CreateIndex
CREATE INDEX "idx_comments_answer_created" ON "comments"("answer_id", "created_at");

-- CreateIndex
CREATE INDEX "idx_comments_parent_id" ON "comments"("parent_id");

-- CreateIndex
CREATE INDEX "idx_comments_author_id" ON "comments"("author_id");

-- CreateIndex
CREATE UNIQUE INDEX "tags_course_id_slug_key" ON "tags"("course_id", "slug");

-- CreateIndex
CREATE INDEX "idx_question_tags_tag_id" ON "question_tags"("tag_id");

-- CreateIndex
CREATE INDEX "idx_votes_target" ON "votes"("target_type", "target_id");

-- CreateIndex
CREATE UNIQUE INDEX "votes_user_id_target_type_target_id_key" ON "votes"("user_id", "target_type", "target_id");

-- CreateIndex
CREATE INDEX "idx_notifications_inbox" ON "notifications"("recipient_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "idx_notifications_course_id" ON "notifications"("course_id");

-- CreateIndex
CREATE UNIQUE INDEX "attachments_object_key_key" ON "attachments"("object_key");

-- CreateIndex
CREATE INDEX "idx_attachments_target" ON "attachments"("target_type", "target_id");

-- CreateIndex
CREATE INDEX "idx_attachments_pending" ON "attachments"("status", "created_at");

-- CreateIndex
CREATE INDEX "idx_attachments_course_id" ON "attachments"("course_id");

-- AddForeignKey
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "courses" ADD CONSTRAINT "courses_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "courses" ADD CONSTRAINT "courses_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "classes" ADD CONSTRAINT "classes_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_members" ADD CONSTRAINT "course_members_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_members" ADD CONSTRAINT "course_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_members" ADD CONSTRAINT "course_members_class_id_course_id_fkey" FOREIGN KEY ("class_id", "course_id") REFERENCES "classes"("id", "course_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "questions" ADD CONSTRAINT "questions_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "questions" ADD CONSTRAINT "questions_class_id_course_id_fkey" FOREIGN KEY ("class_id", "course_id") REFERENCES "classes"("id", "course_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "questions" ADD CONSTRAINT "questions_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "questions" ADD CONSTRAINT "questions_accepted_answer_id_fkey" FOREIGN KEY ("accepted_answer_id") REFERENCES "answers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "answers" ADD CONSTRAINT "answers_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "answers" ADD CONSTRAINT "answers_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comments" ADD CONSTRAINT "comments_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comments" ADD CONSTRAINT "comments_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comments" ADD CONSTRAINT "comments_answer_id_fkey" FOREIGN KEY ("answer_id") REFERENCES "answers"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comments" ADD CONSTRAINT "comments_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "comments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tags" ADD CONSTRAINT "tags_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "question_tags" ADD CONSTRAINT "question_tags_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "question_tags" ADD CONSTRAINT "question_tags_tag_id_fkey" FOREIGN KEY ("tag_id") REFERENCES "tags"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "votes" ADD CONSTRAINT "votes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_recipient_id_fkey" FOREIGN KEY ("recipient_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attachments" ADD CONSTRAINT "attachments_uploader_id_fkey" FOREIGN KEY ("uploader_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attachments" ADD CONSTRAINT "attachments_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ============================================================================
-- 以下为手写 SQL（Prisma 不能表达的约束），与表结构在同一份迁移中，
-- 对应 docs/database.md 第 5、6、7 节。必须随迁移一起执行。
-- ============================================================================

-- ---- 1. 部分唯一索引：软删后可重用邮箱 / 邀请码 / 在籍成员 / 班级名 / 标签 ----
-- Prisma 为 @unique / @@unique 生成的是「全列唯一」，这里先去掉再按 WHERE deleted_at IS NULL 重建。
DROP INDEX IF EXISTS "users_email_key";
CREATE UNIQUE INDEX "uq_users_email_active"
  ON "users" ("email") WHERE "deleted_at" IS NULL;

DROP INDEX IF EXISTS "courses_join_code_key";
CREATE UNIQUE INDEX "uq_courses_join_code_active"
  ON "courses" ("join_code") WHERE "deleted_at" IS NULL;

DROP INDEX IF EXISTS "course_members_course_id_user_id_key";
CREATE UNIQUE INDEX "uq_course_members_course_user_active"
  ON "course_members" ("course_id", "user_id") WHERE "deleted_at" IS NULL;

DROP INDEX IF EXISTS "classes_course_id_name_key";
CREATE UNIQUE INDEX "uq_classes_course_name_active"
  ON "classes" ("course_id", "name") WHERE "deleted_at" IS NULL;

DROP INDEX IF EXISTS "tags_course_id_slug_key";
CREATE UNIQUE INDEX "uq_tags_course_slug_active"
  ON "tags" ("course_id", "slug") WHERE "deleted_at" IS NULL;

-- 采纳：一题只有一个 accepted_answer_id（单列天然唯一）；同一回答不能被两道题同时采纳（部分唯一）。
-- 不把 deleted_at 写进条件，见 database.md 第 6 节。
DROP INDEX IF EXISTS "questions_accepted_answer_id_key";
CREATE UNIQUE INDEX "uq_questions_accepted_answer_id"
  ON "questions" ("accepted_answer_id") WHERE "accepted_answer_id" IS NOT NULL;

-- 微信 openid / unionid 预留：非空且未注销时唯一（MVP 不读写）
CREATE UNIQUE INDEX "uq_users_wechat_openid_active"
  ON "users" ("wechat_openid") WHERE "deleted_at" IS NULL AND "wechat_openid" IS NOT NULL;
CREATE UNIQUE INDEX "uq_users_wechat_unionid_active"
  ON "users" ("wechat_unionid") WHERE "deleted_at" IS NULL AND "wechat_unionid" IS NOT NULL;

-- ---- 2. CHECK 约束 ----
-- 邮箱必须已规范化为小写
ALTER TABLE "users"
  ADD CONSTRAINT "users_email_lowercase" CHECK ("email" = lower("email"));

-- 邀请码：字符集 ABCDEFGHJKMNPQRSTUVWXYZ23456789，10–16 位，存大写
ALTER TABLE "courses"
  ADD CONSTRAINT "courses_join_code_format"
  CHECK ("join_code" ~ '^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{10,16}$');

-- 评论互斥：question_id 与 answer_id 必须且只能有一个非空
ALTER TABLE "comments"
  ADD CONSTRAINT "comments_target_xor"
  CHECK (
    ("question_id" IS NOT NULL AND "answer_id" IS NULL)
    OR ("question_id" IS NULL AND "answer_id" IS NOT NULL)
  );

-- 计数不得为负
ALTER TABLE "questions"
  ADD CONSTRAINT "questions_counts_nonneg"
  CHECK ("view_count" >= 0 AND "vote_count" >= 0 AND "answer_count" >= 0 AND "comment_count" >= 0);
ALTER TABLE "answers"
  ADD CONSTRAINT "answers_counts_nonneg"
  CHECK ("vote_count" >= 0 AND "comment_count" >= 0);

-- 被移除/退出标记只在软删后有值：在籍成员 removal_kind 必须为 NULL
ALTER TABLE "course_members"
  ADD CONSTRAINT "course_members_removal_kind_consistent"
  CHECK ("deleted_at" IS NOT NULL OR "removal_kind" IS NULL);

-- ---- 3. 教师待办部分索引 ----
CREATE INDEX "idx_questions_teacher_queue"
  ON "questions" ("course_id", "created_at" ASC)
  WHERE "deleted_at" IS NULL AND "status" = 'open' AND "accepted_answer_id" IS NULL;

-- ---- 4. 全文检索：pg_trgm ----
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX "idx_questions_title_trgm"
  ON "questions" USING gin ("title" gin_trgm_ops) WHERE "deleted_at" IS NULL;
CREATE INDEX "idx_questions_body_trgm"
  ON "questions" USING gin ("body" gin_trgm_ops) WHERE "deleted_at" IS NULL;
