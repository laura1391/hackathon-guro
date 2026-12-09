"use client";

import { useState, useTransition } from "react";
import { analyzeInquiry } from "@/app/actions";
import type { RfqAnalysis } from "@/lib/rfq/schema";
import { SAMPLE_INQUIRIES } from "@/lib/rfq/samples";
import { Button, Card, ErrorMessage } from "@/components/ui";

export function InquiryStep({
  inquiry,
  onInquiryChange,
  onAnalyzed,
}: {
  inquiry: string;
  onInquiryChange: (v: string) => void;
  onAnalyzed: (spec: RfqAnalysis, demo: boolean) => void;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function submit() {
    setError(null);
    startTransition(async () => {
      const result = await analyzeInquiry(inquiry);
      if (result.ok) onAnalyzed(result.data, result.demo);
      else setError(result.message);
    });
  }

  return (
    <Card
      title="1. 바이어 문의 입력"
      description="해외 바이어의 이메일 본문이나 RFQ 내용을 붙여넣으세요. (PDF · Excel 업로드는 추후 지원 예정)"
    >
      <div className="mb-2 flex flex-wrap gap-1">
        {SAMPLE_INQUIRIES.map((sample) => (
          <Button key={sample.label} size="sm" variant="ghost" onClick={() => onInquiryChange(sample.text)}>
            {sample.label}
          </Button>
        ))}
      </div>
      <textarea
        aria-label="바이어 문의 내용"
        value={inquiry}
        onChange={(e) => onInquiryChange(e.target.value)}
        placeholder={"Dear Sales Team,\n\nWe are interested in purchasing ..."}
        rows={18}
        disabled={pending}
        className="w-full resize-y rounded-lg border border-zinc-300 bg-white p-3 font-mono text-sm leading-relaxed outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-zinc-700 dark:bg-zinc-950"
      />
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button variant="primary" onClick={submit} disabled={pending || !inquiry.trim()}>
          {pending ? "AI가 분석 중입니다…" : "AI 분석하기"}
        </Button>
        {pending && (
          <span className="text-sm text-zinc-500">
            제품 사양 추출 · 누락 정보 확인 중 (보통 10~30초)
          </span>
        )}
      </div>
      {error && (
        <div className="mt-3">
          <ErrorMessage>{error}</ErrorMessage>
        </div>
      )}
    </Card>
  );
}
