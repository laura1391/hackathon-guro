import type { Metadata } from "next";
import { TemplateManager } from "@/components/costs/TemplateManager";
import { PageShell } from "@/components/layout/PageShell";

export const metadata: Metadata = { title: "제품별 원가표 관리 · TradeMate AI" };

/** 제품별 원가 관리 (spec 8-3) */
export default function CostTablesPage() {
  return (
    <PageShell
      eyebrow="Cost Tables"
      title="제품별 원가표 관리"
      description="제품 · 사양별 기준 원가표를 등록하고 수정합니다. 견적 작성 중 수정한 원가는 기준 원가표에 자동으로 반영되지 않으며, 반영하려면 별도로 승인해야 합니다."
    >
      <TemplateManager />
    </PageShell>
  );
}
