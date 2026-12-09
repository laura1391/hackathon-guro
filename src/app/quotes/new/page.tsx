import type { Metadata } from "next";
import { PageShell } from "@/components/layout/PageShell";
import { Workflow } from "@/components/trademate/Workflow";

export const metadata: Metadata = { title: "신규 견적 작성 · TradeMate AI" };

// Claude 분석 요청(Server Action)이 수십 초 걸릴 수 있어 함수 실행 시간 여유를 둔다
export const maxDuration = 120;

/** 신규 견적 작성 (spec 8-2): 7단계 */
export default function NewQuotePage() {
  return (
    <PageShell
      eyebrow="New Quotation"
      title="신규 견적 작성"
      description="바이어 문의 입력부터 AI 사양 분석, 원가 계산, 영문 견적서 PDF 생성까지 단계별로 진행합니다."
    >
      <Workflow />
    </PageShell>
  );
}
