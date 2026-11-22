import type { Metadata } from "next";
import { TeacherPage } from "@/components/pages/TeacherPage";

export const metadata: Metadata = { title: "老师后台" };

export default function Page() {
  return <TeacherPage />;
}
