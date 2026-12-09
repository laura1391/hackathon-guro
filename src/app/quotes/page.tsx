import type { Metadata } from "next";
import { QuoteHistory } from "@/components/quotes/QuoteHistory";

export const metadata: Metadata = { title: "견적 이력 · TradeMate AI" };

export default function QuotesPage() {
  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-6 py-10">
      <header className="mb-6">
        <p className="text-sm font-medium text-blue-600">TradeMate AI</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight">과거 견적 이력</h1>
        <p className="mt-2 text-sm text-zinc-500">
          저장된 견적을 다시 확인하고, 불러오거나 복사해 새 견적을 만들고, 지금의 원가와 비교해 원가 · 마진 변동을 확인합니다.
        </p>
      </header>
      <QuoteHistory />
    </main>
  );
}
