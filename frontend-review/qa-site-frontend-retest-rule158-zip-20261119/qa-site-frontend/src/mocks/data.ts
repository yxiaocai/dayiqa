import type {
  Answer,
  ClassGroup,
  Comment,
  Course,
  Notification,
  Question,
  Tag,
  User,
} from "@/lib/types";

/** 固定时间基准，便于相对时间展示稳定（均为 UTC ISO 8601，以 Z 结尾） */
const t = (offsetHours: number) => {
  const base = new Date("2026-11-10T12:00:00.000Z").getTime();
  return new Date(base - offsetHours * 3600 * 1000).toISOString();
};

export const users: User[] = [
  {
    id: "u-li",
    email: "li@example.com",
    displayName: "小李",
    avatarUrl: null,
    role: "student",
    bio: "计算机 2024 级，正在修数据结构。",
    mustChangePassword: false,
    createdAt: t(24 * 40),
  },
  {
    id: "u-zhang",
    email: "zhang@example.com",
    displayName: "小张",
    avatarUrl: null,
    role: "student",
    bio: "喜欢操作系统和编译原理。",
    mustChangePassword: false,
    createdAt: t(24 * 38),
  },
  {
    id: "u-chen",
    email: "chen@example.com",
    displayName: "小陈",
    avatarUrl: null,
    role: "student",
    bio: null,
    mustChangePassword: false,
    createdAt: t(24 * 30),
  },
  {
    id: "u-wang",
    email: "wang@example.com",
    displayName: "王老师",
    avatarUrl: null,
    role: "teacher",
    bio: "数据结构与算法课程负责人。",
    mustChangePassword: false,
    createdAt: t(24 * 90),
  },
  {
    id: "u-liu",
    email: "liu@example.com",
    displayName: "刘老师",
    avatarUrl: null,
    role: "teacher",
    bio: "高等数学任课教师。",
    mustChangePassword: false,
    createdAt: t(24 * 80),
  },
  {
    id: "u-admin",
    email: "admin@example.com",
    displayName: "管理员",
    avatarUrl: null,
    role: "admin",
    bio: "站点管理员。",
    mustChangePassword: false,
    createdAt: t(24 * 120),
  },
  {
    id: "u-zhao",
    email: "zhao@example.com",
    displayName: "赵老师",
    avatarUrl: null,
    role: "teacher",
    bio: "新开通账号，首次登录须改密。",
    mustChangePassword: true,
    createdAt: t(24 * 2),
  },
];

export const mockPasswords: Record<string, string> = {
  "li@example.com": "student123",
  "zhang@example.com": "student123",
  "chen@example.com": "student123",
  "wang@example.com": "teacher123",
  "liu@example.com": "teacher123",
  "admin@example.com": "admin1234",
  "zhao@example.com": "Temp1234",
};

export const courses: Course[] = [
  {
    id: "c-ds",
    name: "数据结构 2026 秋",
    description: "答疑请先搜再问。支持代码、公式与截图。",
    term: "2026-秋",
    status: "active",
    joinCode: "7K2Q9MAB3X",
    joinCodeExpiresAt: t(-24 * 6),
    myRole: "student",
    studentCount: 40,
    memberCount: 42,
    questionCount: 5,
    createdById: "u-wang",
    ownerId: "u-wang",
    createdAt: t(24 * 60),
  },
  {
    id: "c-os",
    name: "操作系统 2026 秋",
    description: "进程、内存、文件系统答疑。",
    term: "2026-秋",
    status: "archived",
    joinCode: "OS8X21KP4Q",
    joinCodeExpiresAt: t(-24 * 6),
    myRole: "student",
    studentCount: 34,
    memberCount: 36,
    questionCount: 2,
    createdById: "u-wang",
    ownerId: "u-wang",
    createdAt: t(24 * 50),
  },
  {
    id: "c-math",
    name: "高等数学 2026 秋",
    description: "微积分与级数。公式请用 LaTeX。",
    term: "2026-秋",
    status: "active",
    joinCode: "MATH16ZW8R",
    joinCodeExpiresAt: t(-24 * 6),
    myRole: "student",
    studentCount: 78,
    memberCount: 80,
    questionCount: 1,
    createdById: "u-liu",
    ownerId: "u-liu",
    createdAt: t(24 * 55),
  },
  {
    id: "c-algo",
    name: "算法导论 2027 春",
    description: "尚未发布的草稿课程，仅供老师准备。",
    term: "2027-春",
    status: "draft",
    joinCode: "ALGO29WK5M",
    joinCodeExpiresAt: t(-24 * 6),
    myRole: "teacher",
    studentCount: 0,
    memberCount: 1,
    questionCount: 0,
    createdById: "u-wang",
    ownerId: "u-wang",
    createdAt: t(24 * 5),
  },
];

/** 课程成员：userId -> courseId[] 及课内角色 */
export const memberships: { userId: string; courseId: string; role: "teacher" | "student"; classId?: string | null; removalKind?: "removed" | "left" | null; deletedAt?: string | null }[] = [
  { userId: "u-wang", courseId: "c-ds", role: "teacher" },
  { userId: "u-wang", courseId: "c-os", role: "teacher" },
  { userId: "u-wang", courseId: "c-algo", role: "teacher" },
  { userId: "u-liu", courseId: "c-math", role: "teacher" },
  { userId: "u-li", courseId: "c-ds", role: "student" },
  { userId: "u-li", courseId: "c-math", role: "student" },
  { userId: "u-zhang", courseId: "c-ds", role: "student" },
  { userId: "u-zhang", courseId: "c-os", role: "student" },
  { userId: "u-chen", courseId: "c-ds", role: "student" },
  { userId: "u-chen", courseId: "c-os", role: "student" },
  { userId: "u-zhao", courseId: "c-ds", role: "teacher" },
  { userId: "u-chen", courseId: "c-math", role: "student", removalKind: "removed", deletedAt: "2026-10-12T11:20:00.000Z" },
];

export const classes: ClassGroup[] = [
  { id: "cls-ds-1", courseId: "c-ds", name: "1 班" },
  { id: "cls-ds-2", courseId: "c-ds", name: "2 班" },
  { id: "cls-os-1", courseId: "c-os", name: "1 班" },
  { id: "cls-math-a", courseId: "c-math", name: "A 班" },
];

export const tags: Tag[] = [
  { id: "tag-tree", name: "树", slug: "tree", questionCount: 2 },
  { id: "tag-rbtree", name: "红黑树", slug: "rbtree", questionCount: 1 },
  { id: "tag-sort", name: "排序", slug: "sort", questionCount: 1 },
  { id: "tag-process", name: "进程", slug: "process", questionCount: 1 },
  { id: "tag-memory", name: "内存管理", slug: "memory", questionCount: 1 },
  { id: "tag-series", name: "级数", slug: "series", questionCount: 1 },
];

const author = (id: string, isAnonymous = false) => {
  const u = users.find((x) => x.id === id)!;
  if (isAnonymous) {
    return {
      id: null,
      displayName: null,
      avatarUrl: null,
      role: null,
      isAnonymous: true,
    };
  }
  return {
    id: u.id,
    displayName: u.displayName,
    avatarUrl: u.avatarUrl,
    role: u.role,
    isAnonymous: false,
  };
};

export const questions: Question[] = [
  {
    id: "q-001",
    courseId: "c-ds",
    courseName: "数据结构 2026 秋",
    classId: "cls-ds-1",
    className: "1 班",
    title: "红黑树插入后如何旋转？",
    body: `插入结点 \\(42\\) 之后，叔父结点为红，我按教材做了一次变色，但还是不平衡。

当前路径可以简化为：

\`\`\`
        B
       / \\
      R   R
     /
    42
\`\`\`

请问接下来应该：

1. 只变色，还是需要先 LL / LR 旋转？
2. 旋转的轴是祖父还是父亲？

行内公式示例：失衡条件可写成 \\(bh(L) \\neq bh(R)\\)。

块级公式：

$$
\\text{blackHeight}(x) =
\\begin{cases}
0 & x = \\text{NIL} \\\\
\\text{blackHeight}(x.left) + [x.color = BLACK] & \\text{otherwise}
\\end{cases}
$$
`,
    status: "answered",
    isAnonymous: false,
    author: author("u-li"),
    tags: [tags[0], tags[1]],
    voteCount: 6,
    answerCount: 2,
    commentCount: 2,
    viewCount: 48,
    hasAcceptedAnswer: true,
    acceptedAnswerId: "a-001",
    editedAt: t(5),
    pinnedAt: t(4),
    voted: false,
    createdAt: t(30),
    updatedAt: t(6),
  },
  {
    id: "q-002",
    courseId: "c-ds",
    courseName: "数据结构 2026 秋",
    classId: "cls-ds-2",
    className: "2 班",
    title: "快排最坏情况的时间复杂度为什么是 O(n²)？",
    body: `如果每次都选到最小或最大的枢轴，递归树会退化成一条链。

$$
T(n) = T(n-1) + \\Theta(n) = \\Theta(n^2)
$$

想确认：随机选择枢轴后，期望复杂度是否严格等于 \\(O(n \\log n)\\)？还有没有更稳妥的写法（比如三数取中）？`,
    status: "open",
    isAnonymous: false,
    author: author("u-zhang"),
    tags: [tags[2]],
    voteCount: 3,
    answerCount: 0,
    commentCount: 1,
    viewCount: 21,
    hasAcceptedAnswer: false,
    acceptedAnswerId: null,
    voted: false,
    createdAt: t(8),
    updatedAt: t(8),
  },
  {
    id: "q-003",
    courseId: "c-os",
    courseName: "操作系统 2026 秋",
    classId: "cls-os-1",
    className: "1 班",
    title: "进程和线程在地址空间上有什么区别？",
    body: `教材说「线程共享进程地址空间」，但栈是不是各自一份？

请顺便对比一下：

| 资源 | 进程 | 线程 |
| --- | --- | --- |
| 地址空间 | ? | ? |
| 文件描述符 | ? | ? |
| 栈 | ? | ? |

另外，Linux 里 \`fork\` 和 \`clone\` 的差异可以简单提一下吗？`,
    status: "answered",
    isAnonymous: false,
    author: author("u-chen"),
    tags: [tags[3]],
    voteCount: 8,
    answerCount: 1,
    commentCount: 1,
    viewCount: 67,
    hasAcceptedAnswer: false,
    acceptedAnswerId: null,
    voted: false,
    createdAt: t(50),
    updatedAt: t(20),
  },
  {
    id: "q-004",
    courseId: "c-os",
    courseName: "操作系统 2026 秋",
    classId: "cls-os-1",
    className: "1 班",
    title: "页面置换中 Clock 算法和 LRU 差在哪里？",
    body: `作业要求比较 Clock（二次机会）和 LRU。我的理解是 Clock 用访问位做近似，避免维护完整的时间戳或栈。

$$
\\text{缺页率}_{Clock} \\ge \\text{缺页率}_{LRU} \\quad \\text{（通常，但并非在所有引用串上）}
$$

这个不等式是否总是成立？有没有反例？`,
    status: "open",
    isAnonymous: true,
    author: author("u-zhang", true),
    tags: [tags[4]],
    voteCount: 2,
    answerCount: 0,
    commentCount: 0,
    viewCount: 15,
    hasAcceptedAnswer: false,
    acceptedAnswerId: null,
    voted: false,
    createdAt: t(4),
    updatedAt: t(4),
  },
  {
    id: "q-005",
    courseId: "c-math",
    courseName: "高等数学 2026 秋",
    classId: "cls-math-a",
    className: "A 班",
    title: "正项级数的比值审敛法该怎么用？",
    body: `判断级数

$$
\\sum_{n=1}^{\\infty} \\frac{n!}{n^n}
$$

是否收敛。我计算

$$
\\lim_{n \\to \\infty} \\left| \\frac{a_{n+1}}{a_n} \\right| = \\lim_{n \\to \\infty} \\frac{n^n}{(n+1)^n} = \\frac{1}{e} < 1
$$

所以应该绝对收敛。推到 \\(1/e\\) 的那一步有没有写错？`,
    status: "open",
    isAnonymous: false,
    author: author("u-li"),
    tags: [tags[5]],
    voteCount: 4,
    answerCount: 1,
    commentCount: 0,
    viewCount: 33,
    hasAcceptedAnswer: false,
    acceptedAnswerId: null,
    voted: false,
    createdAt: t(16),
    updatedAt: t(10),
  },
  {
    id: "q-006",
    courseId: "c-ds",
    courseName: "数据结构 2026 秋",
    classId: null,
    className: null,
    title: "AVL 树和红黑树该怎么选？",
    body: `插入更频繁的场景，是不是红黑树通常更合适？因为 AVL 要维持更严格的平衡，旋转次数可能更多。

也想看看这两种树查找的最坏高度分别是什么量级。`,
    status: "open",
    isAnonymous: false,
    author: author("u-chen"),
    tags: [tags[0]],
    voteCount: 1,
    answerCount: 0,
    commentCount: 0,
    viewCount: 9,
    hasAcceptedAnswer: false,
    acceptedAnswerId: null,
    voted: false,
    createdAt: t(2),
    updatedAt: t(2),
  },
  {
    id: "q-007",
    courseId: "c-ds",
    courseName: "数据结构 2026 秋",
    classId: "cls-ds-1",
    className: "1 班",
    title: "哈希冲突用开放寻址还是拉链法？",
    body: `装载因子比较高时，开放寻址的探测链会变长。想确认这道题先关闭讨论，已有的回答仍可被采纳。`,
    status: "closed",
    isAnonymous: false,
    author: author("u-li"),
    tags: [tags[2]],
    voteCount: 0,
    answerCount: 1,
    commentCount: 0,
    viewCount: 6,
    hasAcceptedAnswer: false,
    acceptedAnswerId: null,
    voted: false,
    createdAt: t(3),
    updatedAt: t(1),
  },
];

export const answers: Answer[] = [
  {
    id: "a-001",
    questionId: "q-001",
    body: `叔父为红时，先把父亲和叔父改成黑、祖父改成红，然后把「当前结点」上移到祖父，继续检查。

只有叔父为黑（或 NIL）时才需要旋转，旋转轴是**祖父**：

- 祖父-父-己 同侧：一次旋转（LL / RR）
- 异侧：先把父亲旋成同侧，再旋祖父（LR / RL）

你给的例子属于「叔父为红」，**先变色、先不旋转**。若上移后祖父变成新的红结点且其父也是红，再按上面的规则处理。`,
    author: { ...author("u-wang"), courseRole: "teacher" },
    voteCount: 9,
    commentCount: 2,
    voted: false,
    isAccepted: true,
    createdAt: t(20),
    updatedAt: t(20),
  },
  {
    id: "a-002",
    questionId: "q-001",
    body: `我试着画了一遍，变色后如果祖父是根，直接把祖父涂黑即可，因为根必须为黑，这不会破坏黑高。`,
    author: { ...author("u-zhang"), courseRole: "student" },
    voteCount: 2,
    commentCount: 0,
    voted: false,
    isAccepted: false,
    createdAt: t(12),
    updatedAt: t(12),
  },
  {
    id: "a-003",
    questionId: "q-003",
    body: `简要对照：

| 资源 | 进程 | 同一进程内的线程 |
| --- | --- | --- |
| 地址空间（代码/堆/全局数据） | 独立 | **共享** |
| 文件描述符、信号处理 | 独立 | **共享** |
| 栈、寄存器、程序计数器 | 独立 | **各自一份** |

Linux 中 \`clone\` 是更底层的原语，可通过标志选择共享哪些资源；\`fork\` 相当于创建一个共享较少资源的新进程。`,
    author: { ...author("u-wang"), courseRole: "teacher" },
    voteCount: 7,
    commentCount: 1,
    voted: false,
    isAccepted: false,
    createdAt: t(22),
    updatedAt: t(22),
  },
  {
    id: "a-004",
    questionId: "q-005",
    body: `推导是对的：

$$
\\left|\\frac{a_{n+1}}{a_n}\\right|
= \\frac{(n+1)!}{(n+1)^{n+1}} \\cdot \\frac{n^n}{n!}
= \\frac{n^n}{(n+1)^n}
= \\left(\\frac{n}{n+1}\\right)^n
= \\left(1+\\frac{1}{n}\\right)^{-n}
\\to e^{-1}
$$

由比值审敛法，极限小于 1，级数绝对收敛。`,
    author: { ...author("u-liu"), courseRole: "teacher" },
    voteCount: 5,
    commentCount: 0,
    voted: false,
    isAccepted: false,
    createdAt: t(10),
    updatedAt: t(10),
  },
  {
    id: "a-007",
    questionId: "q-007",
    body: `装载因子较高时拉链法更稳，链表过长再改成树。开放寻址适合装载因子较低、缓存友好的场景。`,
    author: author("u-zhang"),
    voteCount: 1,
    commentCount: 0,
    voted: false,
    isAccepted: false,
    createdAt: t(2),
    updatedAt: t(2),
  },
];

export const comments: Comment[] = [
  {
    id: "cm-001",
    author: author("u-li"),
    questionId: "q-001",
    answerId: "a-001",
    parentId: null,
    body: "如果变色后祖父不是根，而且曾祖父这一层又出现双红，是继续同样的规则吗？",
    createdAt: t(18),
    updatedAt: t(18),
  },
  {
    id: "cm-002",
    author: author("u-wang"),
    questionId: "q-001",
    answerId: "a-001",
    parentId: "cm-001",
    body: "对，把当前指针移到祖父后，整套「双红修正」从头再走一遍，直到根或不再双红。",
    createdAt: t(17),
    updatedAt: t(17),
  },
  {
    id: "cm-003",
    author: author("u-chen"),
    questionId: "q-002",
    answerId: null,
    parentId: null,
    body: "我也想问三数取中会不会改变最坏复杂度——最坏仍可能是平方级吧？",
    createdAt: t(5),
    updatedAt: t(5),
  },
  {
    id: "cm-004",
    author: author("u-zhang"),
    questionId: "q-003",
    answerId: "a-003",
    parentId: null,
    body: "谢谢老师！那线程本地存储（TLS）是不是就可以理解成「不共享的全局变量」？",
    createdAt: t(14),
    updatedAt: t(14),
  },
];

export const notifications: Notification[] = [
  {
    id: "n-001",
    type: "answer_accepted",
    entityType: "answer",
    entityId: "a-001",
    payload: {
      questionId: "q-001",
      questionTitle: "红黑树插入后如何旋转？",
      excerpt: "叔父为红时，先把父亲和叔父改成黑……",
    },
    actor: author("u-li"),
    readAt: null,
    createdAt: t(6),
  },
  {
    id: "n-002",
    type: "new_answer",
    entityType: "answer",
    entityId: "a-001",
    payload: {
      questionId: "q-001",
      questionTitle: "红黑树插入后如何旋转？",
      excerpt: "叔父为红时，先把父亲和叔父改成黑……",
    },
    actor: author("u-wang"),
    readAt: t(19),
    createdAt: t(20),
  },
  {
    id: "n-003",
    type: "new_comment",
    entityType: "comment",
    entityId: "cm-003",
    payload: {
      questionId: "q-002",
      questionTitle: "快排最坏情况的时间复杂度为什么是 O(n²)？",
      excerpt: "我也想问三数取中会不会改变最坏复杂度",
    },
    actor: author("u-chen"),
    readAt: null,
    createdAt: t(5),
  },
  {
    id: "n-004",
    type: "new_answer",
    entityType: "answer",
    entityId: "a-004",
    payload: {
      questionId: "q-005",
      questionTitle: "正项级数的比值审敛法该怎么用？",
      excerpt: "推导是对的……极限小于 1，级数绝对收敛。",
    },
    actor: author("u-liu"),
    readAt: null,
    createdAt: t(10),
  },
];

/** 通知接收者：notificationId -> recipientId（一份数据可能发给不同人） */
export const notificationRecipients: Record<string, string> = {
  "n-001": "u-wang",
  "n-002": "u-li",
  "n-003": "u-zhang",
  "n-004": "u-li",
};

export const votes = {
  questions: {} as Record<string, Set<string>>,
  answers: {} as Record<string, Set<string>>,
};
