import type { Metadata } from "next";
import { AdminHomePage } from "@/components/pages/AdminPages";

export const metadata: Metadata = { title: "管理后台" };

export default function Page() {
  return <AdminHomePage />;
}
