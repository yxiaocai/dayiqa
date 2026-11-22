/** 与 /workspace/dayi-qa/backend/docs/api.md v0.3.2 对齐的前端类型 */

export type GlobalRole = "student" | "teacher" | "admin";
export type CourseStatus = "draft" | "active" | "archived";
/**
 * 接口中的课内角色（GET /courses 的 myRole）。
 * 库表枚举只有 student | teacher，负责人为 courses.owner_id；接口序列化为 owner。
 */
export type CourseRole = "owner" | "teacher" | "student";
export type QuestionStatus = "open" | "answered" | "closed" | "hidden";
export type NotificationType =
  | "new_answer"
  | "new_comment"
  | "answer_accepted"
  | "acceptance_changed"
  | "acceptance_revoked"
  | "member_removed";
export type QuestionSort = "latest" | "hot" | "unsolved";
export type MemberStatus = "active" | "removed";
/** 接口响应中仅 "removed" 或 null；主动退出在仓库内部用 "left"，不出现在成员列表。 */
export type RemovalKind = "removed";

/** 班级筛选：不传或 all=全部（含未分班）；none / unassigned=未分班；具体 id=该班且不含未分班。前端「未分班」请求传 none。 */
export const UNASSIGNED_CLASS_ID = "none";

export interface ClassGroup {
  id: string;
  courseId: string;
  name: string;
}

export interface User {
  id: string;
  email: string;
  displayName: string;
  avatarUrl: string | null;
  role: GlobalRole;
  bio: string | null;
  mustChangePassword: boolean;
  emailVerifiedAt?: string | null;
  createdAt: string;
}

export interface UserSummary {
  id: string | null;
  displayName: string | null;
  avatarUrl: string | null;
  role: GlobalRole | null;
  isAnonymous: boolean;
  courseRole?: CourseRole;
  /** 仅本课负责人或共同授课老师可见；对学生不返回 */
  email?: string | null;
}

export interface Course {
  id: string;
  name: string;
  description: string | null;
  term: string | null;
  status: CourseStatus;
  joinCode?: string;
  joinCodeExpiresAt?: string;
  myRole: CourseRole;
  ownerId?: string;
  /** 在籍学生数 */
  studentCount?: number;
  /** 在籍学生加老师（含负责人） */
  memberCount?: number;
  questionCount?: number;
  createdById?: string;
  createdAt: string;
  deletedAt?: string | null;
  /** 共同授课老师（不含负责人）。管理端列表可选返回；api.md 尚未约定此字段。 */
  teachers?: CourseTeacherSummary[];
}

export interface CourseTeacherSummary {
  id: string;
  displayName: string;
  email?: string | null;
}

export interface CourseMember {
  userId: string;
  courseId: string;
  role: CourseRole;
  classId?: string | null;
  joinedAt: string;
  status: MemberStatus;
  /** 被老师移除时为 "removed"；在籍为 null。列表不会出现主动退出。 */
  removalKind: RemovalKind | null;
  /** 被移除时的时间；在籍为 null */
  deletedAt: string | null;
  user: UserSummary;
}

export interface Tag {
  id: string;
  name: string;
  slug: string;
  questionCount?: number;
}

export interface Attachment {
  id: string;
  filename: string;
  contentType: string;
  size: number;
  url: string;
  urlExpiresAt?: string;
}

export interface Question {
  id: string;
  courseId: string;
  courseName?: string;
  classId?: string | null;
  className?: string | null;
  title: string;
  body?: string;
  status: QuestionStatus;
  isAnonymous: boolean;
  /** 学生视角匿名题可能省略或为打码对象，展示时必须容错 */
  author?: UserSummary | null;
  tags: Tag[];
  attachments?: Attachment[];
  voteCount: number;
  answerCount: number;
  commentCount: number;
  viewCount: number;
  hasAcceptedAnswer: boolean;
  acceptedAnswerId?: string | null;
  voted?: boolean;
  pinnedAt?: string | null;
  editedAt?: string | null;
  lastActivityAt?: string;
  createdAt: string;
  updatedAt?: string;
  deletedAt?: string | null;
  /** 仅 GET /search 返回：纯文本摘要，不当 HTML 渲染（api.md §14） */
  snippet?: string;
}

export interface Answer {
  id: string;
  questionId: string;
  body: string;
  author?: UserSummary | null;
  attachments?: Attachment[];
  voteCount: number;
  commentCount: number;
  voted?: boolean;
  isAccepted: boolean;
  isOfficial?: boolean;
  /** 被本课老师隐藏的时间；未隐藏为 null。学生看不到他人的隐藏回答，作者与本课老师可见（api.md 第 7 节） */
  hiddenAt?: string | null;
  /** 软删时间；默认列表不返回，仅教师管理入口可见 */
  deletedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  question?: Pick<Question, "id" | "title" | "courseId" | "courseName">;
}

export interface Comment {
  id: string;
  author?: UserSummary | null;
  questionId?: string | null;
  answerId?: string | null;
  parentId: string | null;
  body: string | null;
  attachments?: Attachment[];
  deleted?: boolean;
  /** 被本课老师隐藏的时间；未隐藏为 null（api.md 第 8.1 节） */
  hiddenAt?: string | null;
  /** 软删时间；默认列表不返回，仅教师管理入口可见 */
  deletedAt?: string | null;
  createdAt: string;
  updatedAt?: string;
  replies?: Comment[];
}

export interface Notification {
  id: string;
  type: NotificationType;
  entityType: string | null;
  entityId: string | null;
  payload: {
    questionId?: string;
    questionTitle?: string;
    /** api.md §12：读取时恒为 null，不返回摘录 */
    excerpt?: string | null;
    message?: string;
  };
  actor?: UserSummary | null;
  readAt: string | null;
  createdAt: string;
  clickable?: boolean;
}

export interface AuthSession {
  user: User;
  accessToken: string;
  expiresIn: number;
  /** 仅小程序 / App 模式出现在响应体；Web 模式不会有此字段 */
  refreshToken?: string;
}

export interface PaginationMeta {
  page: number;
  pageSize: number;
  total: number;
  unreadCount?: number;
}

export interface ApiSuccess<T> {
  success: true;
  data: T;
  meta?: PaginationMeta;
}

export interface ApiErrorBody {
  success: false;
  error: {
    code: string;
    message: string;
    details: { field: string; message: string }[] | null;
  };
}

export type ApiResponse<T> = ApiSuccess<T> | ApiErrorBody;

export interface QuestionListParams {
  courseId?: string;
  /** 班级筛选：不传=全部；none=未分班；具体 id=该班（不含未分班） */
  classId?: string;
  q?: string;
  sort?: QuestionSort;
  tag?: string;
  page?: number;
  pageSize?: number;
  /** 规则 v1.0.7 第 10 条：includeDeleted=true 一并列出软删问题（带 deletedAt），仅本课老师可用；非成员 404、本课学生 403 */
  includeDeleted?: boolean;
}

export interface UploadPresign {
  attachmentId: string;
  uploadUrl: string;
  method: "PUT";
  headers: Record<string, string>;
  expiresAt: string;
}

export interface AttachmentUrl {
  url: string;
  expiresAt: string;
}

export interface AdminStats {
  userCount: number;
  courseCount: number;
  questionCount: number;
  answerCount: number;
}

export interface InviteCode {
  code: string;
  expiresAt: string;
}

export interface TemporaryPasswordResult {
  user: User;
  temporaryPassword: string;
}
