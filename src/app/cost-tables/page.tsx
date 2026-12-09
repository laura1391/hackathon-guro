import type { Metadata } from "next";
import { TemplateManager } from "@/components/costs/TemplateManager";

export const metadata: Metadata = { title: "원가표 관리 · TradeMate AI" };

export default function CostTablesPage() {
  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-6 py-10">
      <header className="mb-6">
        <p className="text-sm font-medium text-blue-600">TradeMate AI</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight">제품별 원가표 관리</h1>
        <p className="mt-2 text-sm text-zinc-500">
          제품 · 사양별 기준 원가표를 등록하고 수정합니다. 견적 작성 중 수정한 원가는 여기 기준 원가표에 자동으로 반영되지
          않으며, 반영하려면 별도로 승인해야 합니다.
        </p>
      </header>
      <TemplateManager />
    </main>
  );
}
