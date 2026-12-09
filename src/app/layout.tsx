import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Sidebar } from "@/components/layout/Sidebar";
import { SpaceBackground } from "@/components/layout/SpaceBackground";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "TradeMate AI",
  description: "해외 바이어 문의 AI 분석 및 견적 지원",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full">
        <SpaceBackground />
        <Sidebar />
        <div className="flex min-h-screen min-w-0 flex-col overflow-x-clip lg:pl-64">{children}</div>
      </body>
    </html>
  );
}
