"use client";

import type { RfqAnalysis } from "@/lib/rfq/schema";
import { calcQuote, costWarnings, formatKrw, formatMoney } from "@/lib/quote/calc";
import { COST_CATEGORIES, CURRENCIES, PRICING_METHODS, type CostSheet, type Currency, type PricingMethod } from "@/lib/quote/types";
import { calcExcelRow, formatRatio, won } from "@/lib/quote/excel-calc";
import { initialExcelBase, sheetToExcelRow } from "@/lib/quote/excel-sheet";
import { CostWarnings } from "./CostStep";
import { ExcelDiffTable } from "./ExcelDiffTable";
import { Badge, Button, Card, inputClass, Notice, NumberInput } from "@/components/ui";

const LOW_MARGIN_PCT = 10;

export function PricingStep({
  spec,
  sheets,
  krwPerUsd,
  quoteCurrency,
  approved,
  onSheetsChange,
  onRateChange,
  onQuoteCurrencyChange,
  onApprovedChange,
  onBack,
  onNext,
}: {
  spec: RfqAnalysis;
  sheets: CostSheet[];
  krwPerUsd: number;
  quoteCurrency: Currency;
  approved: boolean;
  onSheetsChange: (sheets: CostSheet[]) => void;
  onRateChange: (rate: number) => void;
  onQuoteCurrencyChange: (currency: Currency) => void;
  onApprovedChange: (approved: boolean) => void;
  onBack: () => void;
  onNext: () => void;
}) {
  const incoterms = spec.commercial.incoterms.value;
  const calcs = sheets.map((s) => calcQuote(s, { krwPerUsd, quoteCurrency, incoterms }));
  const warnings = sheets.map((s) => costWarnings(s, incoterms).filter((w) => w.level === "warn"));
  const warningCount = warnings.reduce((n, w) => n + w.length, 0);
  const money = (n: number) => formatMoney(n, quoteCurrency);
  const grandTotal = calcs.reduce((sum, c) => sum + c.total, 0);
  const grandTotalKrw = calcs.reduce((sum, c, i) => sum + c.unitPriceKrw * (sheets[i]?.quantity ?? 1), 0);
  const grandCostKrw = calcs.reduce((sum, c) => sum + c.totalCostKrw, 0);
  const grandMarginPct = grandTotalKrw > 0 ? ((grandTotalKrw - grandCostKrw) / grandTotalKrw) * 100 : 0;
  const canApprove = krwPerUsd > 0 && calcs.every((c) => c.unitCostKrw > 0 && c.unitPrice > 0);

  function updateSheet(index: number, patch: Partial<CostSheet>) {
    onSheetsChange(sheets.map((s, i) => (i === index ? { ...s, ...patch } : s)));
  }

  /** 엑셀 방식으로 바꿀 때 기준 금액이 없으면 지금 견적 단가로 채운다 (임의 추정 없음) */
  function toExcel(sheet: CostSheet): CostSheet {
    if (sheet.pricingMethod === "excel") return sheet;
    return {
      ...sheet,
      pricingMethod: "excel",
      unitPriceOverride: null,
      excelBase: sheet.excelBase ?? initialExcelBase(sheet, krwPerUsd, quoteCurrency, incoterms),
    };
  }

  function changeMethod(index: number, method: PricingMethod) {
    onSheetsChange(sheets.map((s, i) => (i !== index ? s : method === "excel" ? toExcel(s) : { ...s, pricingMethod: method })));
  }

  return (
    <div className="space-y-6">
      {/* spec 10. 회사 엑셀 방식 견적 계산표 · 환율별 시뮬레이션 */}
      <ExcelDiffTable
        spec={spec}
        sheets={sheets}
        krwPerUsd={krwPerUsd}
        disabled={approved}
        onSheetsChange={onSheetsChange}
        onRateChange={onRateChange}
        onUseExcelForAll={() => onSheetsChange(sheets.map(toExcel))}
      />

      <Card
        title="견적 단가 · 마진 자동 계산"
        description={`제품별로 Gross Margin(판매가 기준) 또는 Markup(원가 기준)을 선택하세요. 견적 단가는 ${
          quoteCurrency === "USD" ? "1달러" : "1,000원"
        } 단위로 올림하며, 총 견적금액 = 견적 단가 × 수량입니다.`}
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-xs text-zinc-500">
              견적 통화
              <select
                value={quoteCurrency}
                disabled={approved}
                onChange={(e) => onQuoteCurrencyChange(e.target.value as Currency)}
                className={`${inputClass} w-24`}
              >
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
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
          </div>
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
                  <table className="w-full self-start text-sm">
                    <thead>
                      <tr className="text-xs text-zinc-500">
                        <th className="pb-1 text-left font-normal">원가 항목 ({calc.currency})</th>
                        <th className="pb-1 text-right font-normal">1대당</th>
                        <th className="pb-1 text-right font-normal">주문 전체</th>
                      </tr>
                    </thead>
                    <tbody>
                      {COST_CATEGORIES.filter((c) => calc.order[c.key] > 0).map((c) => (
                        <tr key={c.key}>
                          <td className="py-0.5 text-zinc-500">{c.label}</td>
                          <td className="py-0.5 text-right tabular-nums">{formatMoney(calc.perUnit[c.key], calc.currency)}</td>
                          <td className="py-0.5 text-right tabular-nums">{formatMoney(calc.order[c.key], calc.currency)}</td>
                        </tr>
                      ))}
                      <tr className="border-t border-zinc-200 font-semibold dark:border-zinc-800">
                        <td className="pt-1">총원가</td>
                        <td className="pt-1 text-right tabular-nums">{formatMoney(calc.unitCost, calc.currency)}</td>
                        <td className="pt-1 text-right tabular-nums">{formatMoney(calc.orderCost, calc.currency)}</td>
                      </tr>
                      {calc.currency !== "KRW" && (
                        <tr className="text-xs text-zinc-500">
                          <td>원화 환산</td>
                          <td className="text-right tabular-nums">{formatKrw(calc.unitCostKrw)}</td>
                          <td className="text-right tabular-nums">{formatKrw(calc.totalCostKrw)}</td>
                        </tr>
                      )}
                    </tbody>
                  </table>

                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                      <label className="col-span-2 text-xs text-zinc-500">
                        가격 산정 방식
                        <select
                          value={sheet.pricingMethod}
                          disabled={approved || calc.isOverridden}
                          onChange={(e) => changeMethod(index, e.target.value as PricingMethod)}
                          className={`${inputClass} mt-1`}
                        >
                          {PRICING_METHODS.map((m) => (
                            <option key={m.key} value={m.key}>
                              {m.label} — {m.formula}
                            </option>
                          ))}
                        </select>
                      </label>
                      {sheet.pricingMethod === "excel" ? (
                        <ExcelSummary sheet={sheet} product={product} krwPerUsd={krwPerUsd} incoterms={incoterms} />
                      ) : (
                      <>
                      <label className="text-xs text-zinc-500">
                        {sheet.pricingMethod === "margin" ? "목표 마진율 (%)" : "가산율 (%)"}
                        <NumberInput
                          className="mt-1"
                          min={0}
                          max={sheet.pricingMethod === "margin" ? 95 : 1000}
                          step="0.5"
                          value={sheet.pricingPct}
                          disabled={approved || calc.isOverridden}
                          onValueChange={(pricingPct) => updateSheet(index, { pricingPct })}
                        />
                      </label>
                      <label className="text-xs text-zinc-500">
                        단가 직접 입력 ({quoteCurrency})
                        <input
                          type="number"
                          min={0}
                          placeholder="자동 계산"
                          value={sheet.unitPriceOverride ?? ""}
                          disabled={approved}
                          onChange={(e) =>
                            updateSheet(index, {
                              unitPriceOverride: e.target.value === "" ? null : Number(e.target.value),
                            })
                          }
                          className={`${inputClass} mt-1 text-right tabular-nums`}
                        />
                      </label>
                      </>
                      )}
                    </div>

                    <dl className="space-y-1 rounded-md bg-blue-50 p-3 text-sm dark:bg-blue-950/40">
                      <div className="flex justify-between">
                        <dt className="font-semibold">견적 단가</dt>
                        <dd className="text-base font-bold tabular-nums">{money(calc.unitPrice)}</dd>
                      </div>
                      <div className="flex justify-between text-zinc-600 dark:text-zinc-400">
                        <dt>1대당 원가 ({quoteCurrency})</dt>
                        <dd className="tabular-nums">{money(calc.unitCostQuote)}</dd>
                      </div>
                      {quoteCurrency !== "KRW" && (
                        <div className="flex justify-between text-zinc-600 dark:text-zinc-400">
                          <dt>견적 단가 원화 환산</dt>
                          <dd className="tabular-nums">{formatKrw(calc.unitPriceKrw)}</dd>
                        </div>
                      )}
                      <div className="flex justify-between text-zinc-600 dark:text-zinc-400">
                        <dt>1대당 마진</dt>
                        <dd className="tabular-nums">
                          {formatKrw(calc.marginKrwPerUnit)}
                        </dd>
                      </div>
                      <div className="flex justify-between text-zinc-600 dark:text-zinc-400">
                        <dt>마진율 / 가산율</dt>
                        <dd className="tabular-nums">
                          {calc.marginPct.toFixed(1)}% / {calc.markupPct.toFixed(1)}%
                        </dd>
                      </div>
                      <div className="flex justify-between border-t border-blue-200 pt-1 font-semibold dark:border-blue-900">
                        <dt>총 견적금액 (단가 × {sheet.quantity.toLocaleString()}대)</dt>
                        <dd className="tabular-nums">{money(calc.total)}</dd>
                      </div>
                    </dl>
                    {calc.marginPct < LOW_MARGIN_PCT && calc.unitPrice > 0 && (
                      <Notice>
                        {calc.marginPct < 0 ? "⚠ 견적 단가가 원가보다 낮습니다." : `⚠ 마진율이 ${LOW_MARGIN_PCT}% 미만입니다.`}
                      </Notice>
                    )}
                    {calc.unitCostKrw === 0 && <Notice>원가가 0원입니다. 위 원가 항목에 금액을 입력하세요.</Notice>}
                  </div>
                </div>
                <CostWarnings warnings={warnings[index] ?? []} />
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
            <dd className="mt-1 text-xl font-bold tabular-nums">{money(grandTotal)}</dd>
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
            <Button
              variant="primary"
              disabled={!canApprove}
              onClick={() => {
                if (
                  warningCount > 0 &&
                  !confirm(`원가 누락 경고가 ${warningCount}건 있습니다. 확인하지 않은 채로 이 금액을 승인할까요?`)
                ) {
                  return;
                }
                onApprovedChange(true);
              }}
            >
              이 금액으로 승인
            </Button>
          )}
          {warningCount > 0 && !approved && (
            <Badge tone="missing">원가 누락 경고 {warningCount}건</Badge>
          )}
          {!canApprove && !approved && (
            <span className="self-center text-xs text-zinc-500">모든 제품의 원가와 단가가 0보다 커야 승인할 수 있습니다.</span>
          )}
        </div>
      </Card>

      <div className="flex flex-wrap justify-between gap-2">
        <Button onClick={onBack} disabled={approved}>
          ← 원가표 불러오기
        </Button>
        <Button variant="primary" onClick={onNext} disabled={!approved}>
          다음: 영문 견적서 내용 확인 →
        </Button>
      </div>
    </div>
  );
}

/** 엑셀 방식 제품의 요약: 기준 금액은 위 계산표에서 입력 */
function ExcelSummary({
  sheet,
  product,
  krwPerUsd,
  incoterms,
}: {
  sheet: CostSheet;
  product: RfqAnalysis["products"][number];
  krwPerUsd: number;
  incoterms: string | null;
}) {
  const r = calcExcelRow(sheetToExcelRow(sheet, product, krwPerUsd, incoterms), krwPerUsd);
  const base = sheet.excelBase;
  return (
    <div className="col-span-2 rounded-md border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
      <p>
        USD 기준 금액:{" "}
        <strong className="text-slate-900">
          {base?.kind === "usd" ? `$${base.usdUnitPrice.toLocaleString()} × ${krwPerUsd.toLocaleString()}원 = ` : ""}{won(r.baseKrw)}
        </strong>{" "}
        (위 계산표에서 입력)
      </p>
      <p className="mt-1">
        재료비 비율 {formatRatio(r.materialRatio)} · 단위당 차액 {won(r.unitDiff)} · 차액 합계 {won(r.totalDiff)}
      </p>
    </div>
  );
}
