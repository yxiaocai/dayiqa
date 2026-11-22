import type { Metadata } from "next";
import { QuestionDetailPage } from "@/components/pages/QuestionDetailPage";

export const metadata: Metadata = { title: "问题详情" };

export default function Page() {
  return <QuestionDetailPage />;
}
