import type { User } from '@prisma/client';

/** api.md 2.8 节的 user 对象（login / refresh / GET /users/me 共用），不含密码哈希等敏感字段 */
export function toUserView(u: User) {
  return {
    id: u.id,
    email: u.email,
    displayName: u.displayName,
    avatarUrl: u.avatarUrl,
    role: u.role,
    bio: u.bio,
    mustChangePassword: u.mustChangePassword,
    createdAt: u.createdAt.toISOString(),
  };
}

export type UserView = ReturnType<typeof toUserView>;
