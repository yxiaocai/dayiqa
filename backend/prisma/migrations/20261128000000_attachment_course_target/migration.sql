-- 课程描述里的图片挂到课程上（target_type = course，target_id = course_id）。
-- 这样课内成员可以按课程可见性取签名地址，同时不把「尚未挂到内容的 ready」当成公开图片。
ALTER TYPE "attachment_target_type" ADD VALUE IF NOT EXISTS 'course';
