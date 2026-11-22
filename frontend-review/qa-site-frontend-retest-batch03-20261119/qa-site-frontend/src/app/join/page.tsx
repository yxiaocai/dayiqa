import type { Metadata } from "next";
import { JoinPage } from "@/components/pages/JoinPage";

export const metadata: Metadata = { title: "加入课程" };

export default function Page() {
  return <JoinPage />;
}
