import type { Metadata } from "next";
import { AskPage } from "@/components/pages/AskPage";

export const metadata: Metadata = { title: "提问" };

export default function Page() {
  return <AskPage />;
}
