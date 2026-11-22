import type { Metadata } from "next";
import { EditQuestionPage } from "@/components/pages/EditQuestionPage";

export const metadata: Metadata = { title: "编辑问题" };

export default function Page() {
  return <EditQuestionPage />;
}
