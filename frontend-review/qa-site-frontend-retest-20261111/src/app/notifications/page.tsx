import type { Metadata } from "next";
import { NotificationsPage } from "@/components/pages/NotificationsPage";

export const metadata: Metadata = { title: "通知" };

export default function Page() {
  return <NotificationsPage />;
}
