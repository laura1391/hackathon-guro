import type { Metadata } from "next";
import { PageShell } from "@/components/layout/PageShell";
import { QuoteHistory } from "@/components/quotes/QuoteHistory";

export const metadata: Metadata = { title: "견적 이력 · TradeMate AI" };

/** 견적 이력 (spec 7, 8-4) */
export default function QuotesPage() {
  return (
    <PageShell
      eyebrow="Quotation History"
      title="견적 이력"
      description="저장된 견적을 다시 확인하고, 불러오거나 복사해 새 견적을 만들고, 지금의 원가와 비교해 원가 · 마진 변동을 확인합니다."
    >
      <QuoteHistory />
    </PageShell>
  );
}
