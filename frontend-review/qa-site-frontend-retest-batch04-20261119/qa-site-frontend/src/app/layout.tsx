import type { Metadata } from "next";
import { Providers } from "@/components/Providers";
import { Navbar } from "@/components/Navbar";
import { BottomNav } from "@/components/BottomNav";
import { PasswordGate } from "@/components/PasswordGate";
import { APP_VERSION, USE_MOCK } from "@/lib/runtime-config";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "师生答疑",
    template: "%s · 师生答疑",
  },
  description: "面向课程与班级的师生答疑网站",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="zh-CN" className="h-full overflow-x-hidden antialiased">
      <body className="flex min-h-full max-w-full flex-col overflow-x-hidden bg-background text-foreground">
        <Providers>
          <PasswordGate>
            <Navbar />
            <main className="min-w-0 flex-1 px-0 pb-6 md:pb-10">{children}</main>
            <footer className="border-t border-slate-200/80 bg-white/60 px-4 pb-[calc(5.25rem+env(safe-area-inset-bottom))] pt-5 text-center text-xs text-slate-400 md:pb-5">
              {`师生答疑网站前端 v${APP_VERSION}${USE_MOCK ? " · 当前使用 Mock 数据" : ""}`}
            </footer>
            <BottomNav />
          </PasswordGate>
        </Providers>
      </body>
    </html>
  );
}
