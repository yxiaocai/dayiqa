import type { Metadata } from "next";
import { AdminCoursesPage } from "@/components/pages/AdminPages";

export const metadata: Metadata = { title: "课程管理" };

export default function Page() {
  return <AdminCoursesPage />;
}
