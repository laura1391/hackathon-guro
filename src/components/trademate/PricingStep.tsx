"use client";

import type { RfqAnalysis } from "@/lib/rfq/schema";
import { calcQuote, formatKrw, formatUsd } from "@/lib/quote/calc";
import { COST_CATEGORIES, type CostSheet } from "@/lib/quote/types";
import { Badge, Button, Card, inputClass, Notice, NumberInput } from "./ui";

const LOW_MARGIN_PCT = 10;

export function PricingStep({
  spec,
  sheets,
  krwPerUsd,
  approved,
  onSheetsChange,
  onRateChange,
  onApprovedChange,
  onBack,
  onNext,
}: {
  spec: RfqAnalysis;
  sheets: CostSheet[];
  krwPerUsd: number;
  approved: boolean;
  onSheetsChange: (sheets: CostSheet[]) => void;
  onRateChange: (rate: number) => void;
  onApprovedChange: (approved: boolean) => void;
  onBack: () => void;
  onNext: () => void;
}) {
  const calcs = sheets.map((s) => calcQuote(s, krwPerUsd));
  const grandTotalUsd = calcs.reduce((sum, c) => sum + c.totalUsd, 0);
  const grandCostKrw = calcs.reduce((sum, c) => sum + c.totalCostKrw, 0);
  const grandMarginPct =
    grandTotalUsd > 0 ? ((grandTotalUsd * krwPerUsd - grandCostKrw) / (grandTotalUsd * krwPerUsd)) * 100 : 0;
  const canApprove = krwPerUsd > 0 && calcs.every((c) => c.unitCostKrw > 0 && c.unitPriceUsd > 0);

  function updateSheet(index: number, patch: Partial<CostSheet>) {
    onSheetsChange(sheets.map((s, i) => (i === index ? { ...s, ...patch } : s)));
  }

  return (
    <div className="space-y-6">
      <Card
        title="4. 견적 단가 · 마진 산출"
        description="마진율은 판매가 기준입니다: 견적 단가 = 총원가 ÷ (1 − 마진율). USD 단가는 1달러 단위로 올림합니다."
        actions={
          <label className="flex items-center gap-2 text-xs text-zinc-500">
            환율 (원/USD)
            <NumberInput
              className="w-28"
              min={1}
              value={krwPerUsd}
              disabled={approved}
              onValueChange={onRateChange}
            />
          </label>
        }
      >
        <div className="space-y-6">
          {spec.products.map((product, index) => {
            const sheet = sheets[index];
            const calc = calcs[index];
            if (!sheet || !calc) return null;
            const title = [product.product_type.value ?? product.product_name ?? `제품 ${index + 1}`, product.capacity.value]
              .filter(Boolean)
              .join(" ");
            return (
              <div key={index} className="rounded-md border border-zinc-200 p-4 dark:border-zinc-800">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold">
                    {spec.products.length > 1 && `제품 ${index + 1} · `}
                    {title}
                  </h3>
                  <span className="text-xs text-zinc-500">수량 {sheet.quantity.toLocaleString()}대</span>
                </div>

                <div className="grid gap-6 md:grid-cols-2">
                  <dl className="space-y-1 text-sm">
                    {COST_CATEGORIES.filter((c) => calc.byCategory[c.key] > 0).map((c) => (
                      <div key={c.key} className="flex justify-between">
                        <dt className="text-zinc-500">{c.label}</dt>
                        <dd className="tabular-nums">{formatKrw(calc.byCategory[c.key])}</dd>
                      </div>
                    ))}
                    <div className="flex justify-between border-t border-zinc-200 pt-1 font-semibold dark:border-zinc-800">
                      <dt>1대당 총원가</dt>
                      <dd className="tabular-nums">{formatKrw(calc.unitCostKrw)}</dd>
                    </div>
                  </dl>

                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                      <label className="text-xs text-zinc-500">
                        목표 마진율 (%)
                        <NumberInput
                          className="mt-1"
                          min={0}
                          max={95}
                          step="0.5"
                          value={sheet.marginPct}
                          disabled={approved || calc.isOverridden}
                          onValueChange={(marginPct) => updateSheet(index, { marginPct })}
                        />
                      </label>
                      <label className="text-xs text-zinc-500">
                        단가 직접 입력 (USD)
                        <input
                          type="number"
                          min={0}
                          placeholder="자동 계산"
                          value={sheet.unitPriceUsdOverride ?? ""}
                          disabled={approved}
                          onChange={(e) =>
                            updateSheet(index, {
                              unitPriceUsdOverride: e.target.value === "" ? null : Number(e.target.value),
                            })
                          }
                          className={`${inputClass} mt-1 text-right tabular-nums`}
                        />
                      </label>
                    </div>

                    <dl className="space-y-1 rounded-md bg-blue-50 p-3 text-sm dark:bg-blue-950/40">
                      <div className="flex justify-between">
                        <dt className="font-semibold">견적 단가</dt>
                        <dd className="text-base font-bold tabular-nums">{formatUsd(calc.unitPriceUsd)}</dd>
                      </div>
                      <div className="flex justify-between text-zinc-600 dark:text-zinc-400">
                        <dt>원화 환산</dt>
                        <dd className="tabular-nums">{formatKrw(calc.unitPriceKrw)}</dd>
                      </div>
                      <div className="flex justify-between text-zinc-600 dark:text-zinc-400">
                        <dt>1대당 마진</dt>
                        <dd className="tabular-nums">
                          {formatKrw(calc.marginKrwPerUnit)} ({calc.marginPct.toFixed(1)}%)
                        </dd>
                      </div>
                      <div className="flex justify-between border-t border-blue-200 pt-1 font-semibold dark:border-blue-900">
                        <dt>금액 합계</dt>
                        <dd className="tabular-nums">{formatUsd(calc.totalUsd)}</dd>
                      </div>
                    </dl>
                    {calc.marginPct < LOW_MARGIN_PCT && calc.unitPriceUsd > 0 && (
                      <Notice>
                        {calc.marginPct < 0 ? "⚠ 견적 단가가 원가보다 낮습니다." : `⚠ 마진율이 ${LOW_MARGIN_PCT}% 미만입니다.`}
                      </Notice>
                    )}
                    {calc.unitCostKrw === 0 && <Notice>원가가 0원입니다. 3단계에서 원가 항목을 입력하세요.</Notice>}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      {/* 사용자 최종 검토 · 승인 */}
      <Card
        title="최종 금액 검토 · 승인"
        actions={approved ? <Badge tone="ok">승인 완료</Badge> : <Badge tone="missing">승인 대기</Badge>}
      >
        <dl className="grid gap-4 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-xs text-zinc-500">견적 총액 ({spec.commercial.incoterms.value ?? "인코텀즈 미정"})</dt>
            <dd className="mt-1 text-xl font-bold tabular-nums">{formatUsd(grandTotalUsd)}</dd>
          </div>
          <div>
            <dt className="text-xs text-zinc-500">총원가</dt>
            <dd className="mt-1 text-xl font-semibold tabular-nums">{formatKrw(grandCostKrw)}</dd>
          </div>
          <div>
            <dt className="text-xs text-zinc-500">전체 마진율</dt>
            <dd className="mt-1 text-xl font-semibold tabular-nums">{grandMarginPct.toFixed(1)}%</dd>
          </div>
        </dl>
        <div className="mt-4 flex flex-wrap gap-2">
          {approved ? (
            <Button onClick={() => onApprovedChange(false)}>승인 취소 (금액 수정)</Button>
          ) : (
            <Button variant="primary" disabled={!canApprove} onClick={() => onApprovedChange(true)}>
              이 금액으로 승인
            </Button>
          )}
          {!canApprove && !approved && (
            <span className="self-center text-xs text-zinc-500">모든 제품의 원가와 단가가 0보다 커야 승인할 수 있습니다.</span>
          )}
        </div>
      </Card>

      <div className="flex flex-wrap justify-between gap-2">
        <Button onClick={onBack} disabled={approved}>
          ← 원가 계산
        </Button>
        <Button variant="primary" onClick={onNext} disabled={!approved}>
          다음: 영문 견적서 PDF
        </Button>
      </div>
    </div>
  );
}
