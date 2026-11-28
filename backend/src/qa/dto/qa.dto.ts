import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min, ValidateIf,
} from 'class-validator';
import { CodePointLength } from '../../common/utils/validation';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const toBool = ({ value }: { value: unknown }) => (value === 'true' ? true : value === 'false' ? false : value);

/** 标题 5–80 字；正文 / 回答 ≤ 10000 字；追问 ≤ 2000 字（按 Unicode 码点，api.md 1.3） */
export const TITLE_MIN = 5;
export const TITLE_MAX = 80;
export const BODY_MAX = 10000;
export const COMMENT_MAX = 2000;
export const MAX_ATTACHMENTS = 9;

export class PageQuery {
  @IsOptional() @Type(() => Number)
  @IsInt({ message: 'page 必须为整数' }) @Min(1, { message: 'page 最小为 1' })
  page?: number = 1;

  @IsOptional() @Type(() => Number)
  @IsInt({ message: 'pageSize 必须为整数' }) @Min(1, { message: 'pageSize 最小为 1' }) @Max(50, { message: 'pageSize 最大为 50' })
  pageSize?: number = 20;
}

export class IncludeDeletedQuery extends PageQuery {
  /** 仅本课负责人 / 共同授课老师可用（PRD v1.0.7 第 10 条）：非成员 404，学生 403 */
  @IsOptional() @Transform(toBool)
  @IsBoolean({ message: 'includeDeleted 只能是 true / false' })
  includeDeleted?: boolean;
}

// ------------------------------------------------------------------ 问题

export class CreateQuestionDto {
  @Transform(trim)
  @IsString({ message: '标题必须为字符串' })
  @CodePointLength(TITLE_MIN, TITLE_MAX, { message: '标题长度须为 5–80 字' })
  title: string;

  @IsOptional()
  @IsString({ message: '正文必须为字符串' })
  @CodePointLength(0, BODY_MAX, { message: '正文最多 10000 字' })
  body?: string;

  @IsOptional() @IsBoolean({ message: 'isAnonymous 必须为布尔值' })
  isAnonymous?: boolean;

  /** `anonymous` 与 `isAnonymous` 同义（api.md 6.2） */
  @IsOptional() @IsBoolean({ message: 'anonymous 必须为布尔值' })
  anonymous?: boolean;

  @IsOptional() @ValidateIf((_o, v) => v !== null)
  @IsUUID(undefined, { message: 'classId 必须是班级 id' })
  classId?: string | null;

  @IsOptional() @IsArray({ message: 'tagIds 必须是数组' }) @ArrayMaxSize(10, { message: 'tagIds 最多 10 个' })
  @IsUUID(undefined, { each: true, message: 'tagIds 里必须是标签 id' })
  tagIds?: string[];

  /** 与正文里的 attachment:// 取并集，最多 9 张，归属由附件模块校验 */
  @IsOptional() @IsArray() @ArrayMaxSize(MAX_ATTACHMENTS, { message: '单篇最多 9 张图片' })
  @IsUUID(undefined, { each: true, message: 'attachmentIds 里必须是附件 id' })
  attachmentIds?: string[];
}

export class UpdateQuestionDto {
  @IsOptional() @Transform(trim)
  @IsString({ message: '标题必须为字符串' })
  @CodePointLength(TITLE_MIN, TITLE_MAX, { message: '标题长度须为 5–80 字' })
  title?: string;

  @IsOptional()
  @IsString({ message: '正文必须为字符串' })
  @CodePointLength(0, BODY_MAX, { message: '正文最多 10000 字' })
  body?: string;

  @IsOptional() @ValidateIf((_o, v) => v !== null)
  @IsUUID(undefined, { message: 'classId 必须是班级 id' })
  classId?: string | null;

  @IsOptional() @IsArray({ message: 'tagIds 必须是数组' }) @ArrayMaxSize(10, { message: 'tagIds 最多 10 个' })
  @IsUUID(undefined, { each: true, message: 'tagIds 里必须是标签 id' })
  tagIds?: string[];

  /** 关闭（作者或本课老师）；`open` 表示重新打开（实现选择，见 README） */
  @IsOptional() @IsIn(['open', 'closed'], { message: 'status 只能是 open / closed' })
  status?: 'open' | 'closed';

  @IsOptional() @IsArray() @ArrayMaxSize(MAX_ATTACHMENTS, { message: '单篇最多 9 张图片' })
  @IsUUID(undefined, { each: true, message: 'attachmentIds 里必须是附件 id' })
  attachmentIds?: string[];
}

export const QUESTION_LIST_STATUSES = ['open', 'answered', 'closed', 'hidden'] as const;

export class ListCourseQuestionsQuery extends IncludeDeletedQuery {
  @IsOptional() @IsIn(QUESTION_LIST_STATUSES as unknown as string[], { message: 'status 只能是 open / answered / closed / hidden' })
  status?: (typeof QUESTION_LIST_STATUSES)[number];

  @IsOptional() @IsUUID(undefined, { message: 'authorId 必须是用户 id' })
  authorId?: string;

  @IsOptional() @Transform(toBool) @IsBoolean({ message: 'mine 只能是 true / false' })
  mine?: boolean;

  /** 班级 id；all / none / unassigned 见 api.md 6.0 */
  @IsOptional() @IsString() @MaxLength(36)
  classId?: string;

  @IsOptional() @IsUUID(undefined, { message: 'tag 必须是标签 id' })
  tag?: string;
}

export class FeedQuery extends PageQuery {
  @IsOptional() @IsUUID(undefined, { message: 'courseId 必须是课程 id' })
  courseId?: string;

  @IsOptional() @IsString() @MaxLength(36)
  classId?: string;

  @IsOptional() @IsUUID(undefined, { message: 'tag 必须是标签 id' })
  tag?: string;

  @IsOptional() @IsIn(['latest', 'hot', 'unsolved'], { message: 'sort 只能是 latest / hot / unsolved' })
  sort?: 'latest' | 'hot' | 'unsolved';
}

export class AdminListQuestionsQuery extends PageQuery {
  @IsOptional() @IsIn(['hidden', 'deleted'], { message: 'status 只能是 hidden / deleted' })
  status?: 'hidden' | 'deleted';

  @IsOptional() @IsUUID(undefined, { message: 'courseId 必须是课程 id' })
  courseId?: string;
}

// ------------------------------------------------------------------ 回答 / 追问

export const ANSWER_SORTS = ['createdAt:asc', 'createdAt:desc', 'voteCount:desc'] as const;

export class ListAnswersQuery extends IncludeDeletedQuery {
  @IsOptional() @IsIn(ANSWER_SORTS as unknown as string[], { message: 'sort 只能是 createdAt:asc / createdAt:desc / voteCount:desc' })
  sort?: (typeof ANSWER_SORTS)[number];
}

export class CreateAnswerDto {
  @IsOptional()
  @IsString({ message: '正文必须为字符串' })
  @CodePointLength(0, BODY_MAX, { message: '回答正文最多 10000 字' })
  body?: string;

  @IsOptional() @IsArray() @ArrayMaxSize(MAX_ATTACHMENTS, { message: '单篇最多 9 张图片' })
  @IsUUID(undefined, { each: true, message: 'attachmentIds 里必须是附件 id' })
  attachmentIds?: string[];
}

export class UpdateAnswerDto extends CreateAnswerDto {}

export class CreateCommentDto {
  @IsString({ message: '追问内容必须为字符串' })
  @CodePointLength(1, COMMENT_MAX, { message: '追问内容为 1–2000 字' })
  body: string;

  @IsOptional() @ValidateIf((_o, v) => v !== null)
  @IsUUID(undefined, { message: 'parentId 必须是追问 id' })
  parentId?: string | null;

  @IsOptional() @IsArray() @ArrayMaxSize(MAX_ATTACHMENTS, { message: '单篇最多 9 张图片' })
  @IsUUID(undefined, { each: true, message: 'attachmentIds 里必须是附件 id' })
  attachmentIds?: string[];
}

export class UpdateCommentDto {
  @IsString({ message: '追问内容必须为字符串' })
  @CodePointLength(1, COMMENT_MAX, { message: '追问内容为 1–2000 字' })
  body: string;

  @IsOptional() @IsArray() @ArrayMaxSize(MAX_ATTACHMENTS, { message: '单篇最多 9 张图片' })
  @IsUUID(undefined, { each: true, message: 'attachmentIds 里必须是附件 id' })
  attachmentIds?: string[];
}

export class AcceptAnswerDto {
  @IsUUID(undefined, { message: 'answerId 必须是回答 id' })
  answerId: string;
}

export class SearchQuery extends PageQuery {
  @IsOptional() @IsString({ message: 'q 必须为字符串' }) @MaxLength(200, { message: 'q 最多 200 字' })
  q?: string;

  @IsOptional() @IsUUID(undefined, { message: 'courseId 必须是课程 id' })
  courseId?: string;

  @IsOptional() @IsString() @MaxLength(36)
  classId?: string;

  @IsOptional() @IsUUID(undefined, { message: 'tag 必须是标签 id' })
  tag?: string;
}

/** GET /teacher/queue 与 GET /admin/question-queue */
export class TeacherQueueQuery extends PageQuery {
  @IsOptional() @IsUUID(undefined, { message: 'courseId 必须是课程 id' })
  courseId?: string;

  @IsOptional() @IsString() @MaxLength(64)
  classId?: string;
}

export class AdminSearchQuery extends SearchQuery {
  /** 后台搜索：软删项需显式 includeDeleted=true */
  @IsOptional() @Transform(toBool) @IsBoolean({ message: 'includeDeleted 只能是 true / false' })
  includeDeleted?: boolean;
}

export class NotificationsQuery extends PageQuery {
  @IsOptional() @Transform(toBool) @IsBoolean({ message: 'unread 只能是 true / false' })
  unread?: boolean;
}
