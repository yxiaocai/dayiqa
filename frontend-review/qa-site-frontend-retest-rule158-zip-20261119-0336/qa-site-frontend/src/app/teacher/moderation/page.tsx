import type { Metadata } from "next";
import { TeacherModerationPage } from "@/components/pages/TeacherModerationPage";

export const metadata: Metadata = { title: "内容治理" };

export default function Page() {
  return <TeacherModerationPage />;
}
