import type { Metadata } from "next";
import { TeacherCoursePage } from "@/components/pages/TeacherCoursePage";

export const metadata: Metadata = { title: "课程管理" };

export default function Page() {
  return <TeacherCoursePage />;
}
