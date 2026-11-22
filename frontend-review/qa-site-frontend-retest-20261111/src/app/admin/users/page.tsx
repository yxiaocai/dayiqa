import type { Metadata } from "next";
import { AdminUsersPage } from "@/components/pages/AdminPages";

export const metadata: Metadata = { title: "用户管理" };

export default function Page() {
  return <AdminUsersPage />;
}
