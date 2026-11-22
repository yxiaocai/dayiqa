import type { Metadata } from "next";
import { AdminContentPage } from "@/components/pages/AdminPages";

export const metadata: Metadata = { title: "内容恢复" };

export default function Page() {
  return <AdminContentPage />;
}
