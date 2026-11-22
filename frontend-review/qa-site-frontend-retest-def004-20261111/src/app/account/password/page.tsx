import type { Metadata } from "next";
import { PasswordPage } from "@/components/pages/PasswordPage";

export const metadata: Metadata = { title: "修改密码" };

export default function Page() {
  return <PasswordPage />;
}
