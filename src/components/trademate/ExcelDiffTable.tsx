"use client";

import type { RfqAnalysis } from "@/lib/rfq/schema";
import { formatRatio, formatRatioPct, formatWon, SIMULATION_RATES, won, type BaseAmount } from "@/lib/quote/excel-calc";
import { excelResultFor, simulateSheets } from "@/lib/quote/excel-sheet";
import type { CostSheet } from "@/lib/quote/types";
import { Badge, Button, Card, inputClass, NumberInput } from "@/components/ui";

/**
 * 회사 엑셀 방식 견적 계산표 (spec 10).
 * 제품명 | 용량 | 수량 | 재료비 | 포장비 | 물류비 | 외주비 | USD 기준 금액 | 재료비 비율 | 단위당 차액 | 차액 합계
 * 계산은 lib/quote/excel-calc.ts의 함수로만 한다. 표시만 원 단위로 반올림.
 */
export function ExcelDiffTable({
  spec,
  sheets,
  krwPerUsd,
  disabled,
  onSheetsChange,
  onRateChange,
  onUseExcelForAll,
}: {
  spec: RfqAnalysis;
  sheets: CostSheet[];
  krwPerUsd: number;
  disabled: boolean;
  onSheetsChange: (sheets: CostSheet[]) => void;
  onRateChange: (rate: number) => void;
  /** 아직 엑셀 방식이 아닌 제품을 모두 엑셀 방식으로 */
  onUseExcelForAll: () => void;
}) {
  const incoterms = spec.commercial.incoterms.value;
  const excelIdx = sheets.map((s, i) => (s.pricingMethod === "excel" ? i : -1)).filter((i) => i >= 0);
  const excelSheets = excelIdx.map((i) => sheets[i]);
  const excelProducts = excelIdx.map((i) => spec.products[i]);
  const { rows, result } = excelResultFor(excelSheets, excelProducts, krwPerUsd, incoterms);
  const sims = simulateSheets(excelSheets, excelProducts, incoterms);
  const notExcel = sheets.length - excelIdx.length;

  function patch(sheetIndex: number, p: Partial<CostSheet>) {
    onSheetsChange(sheets.map((s, i) => (i === sheetIndex ? { ...s, ...p } : s)));
  }
  function setBase(sheetIndex: number, base: BaseAmount) {
    patch(sheetIndex, { excelBase: base });
  }

  return (
    <Card
      title="회사 엑셀 방식 견적 계산표"
      description="차액 = USD 기준 금액 − 재료비 − 포장비 − 물류비 − 외주비 · 재료비 비율 = 재료비 ÷ USD 기준 금액 · 차액 합계 = 단위당 차액 × 수량"
      actions={
        notExcel > 0 && !disabled ? (
          <Button size="sm" variant="primary" onClick={onUseExcelForAll}>
            {excelIdx.length === 0 ? "엑셀 방식으로 계산하기" : `나머지 ${notExcel}개 제품도 엑셀 방식으로`}
          </Button>
        ) : undefined
      }
    >
      {/* 환율 선택 */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-slate-500">적용 환율 (원/USD)</span>
        {SIMULATION_RATES.map((r) => (
          <button
            key={r}
            type="button"
            disabled={disabled}
            onClick={() => onRateChange(r)}
            aria-pressed={krwPerUsd === r}
            className={`rounded-full border px-3 py-1 text-xs font-semibold tabular-nums transition disabled:opacity-50 ${
              krwPerUsd === r ? "border-blue-600 bg-blue-600 text-white" : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            {r.toLocaleString()}원
          </button>
        ))}
        <span className="flex items-center gap-1 whitespace-nowrap text-xs text-slate-500">
          직접 입력
          <NumberInput className="w-24!" min={1} value={krwPerUsd} disabled={disabled} onValueChange={onRateChange} />
        </span>
      </div>

      {excelIdx.length === 0 ? (
        <p className="rounded-lg border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
          엑셀 방식으로 계산 중인 제품이 없습니다. 위 버튼을 누르거나 아래 제품별 &lsquo;가격 산정 방식&rsquo;에서 &lsquo;회사 엑셀 방식&rsquo;을
          고르세요.
        </p>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[60rem] text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-right text-xs text-slate-500">
                  <th className="py-2 pr-2 text-left font-medium">제품명</th>
                  <th className="py-2 pr-2 font-medium">용량</th>
                  <th className="py-2 pr-2 font-medium">수량</th>
                  <th className="py-2 pr-2 font-medium" title="BOM 자재비 + 기타 비용">재료비*</th>
                  <th className="py-2 pr-2 font-medium">포장비</th>
                  <th className="py-2 pr-2 font-medium">물류비</th>
                  <th className="py-2 pr-2 font-medium">외주비</th>
                  <th className="py-2 pr-2 font-medium">USD 기준 금액</th>
                  <th className="py-2 pr-2 font-medium">재료비 비율</th>
                  <th className="py-2 pr-2 font-medium">단위당 차액</th>
                  <th className="py-2 font-medium">차액 합계</th>
                </tr>
              </thead>
              <tbody>
                {excelIdx.map((sheetIndex, k) => {
                  const row = rows[k];
                  const res = result.rows[k];
                  const sheet = sheets[sheetIndex];
                  const base = sheet.excelBase ?? { kind: "krw" as const, krwAmount: 0 };
                  return (
                    <tr key={sheetIndex} className="border-b border-slate-100 align-top">
                      <td className="py-2 pr-2">
                        <p className="font-medium text-slate-900">{row.name}</p>
                        {row.spec && <p className="text-xs text-slate-500">{row.spec}</p>}
                      </td>
                      <td className="py-2 pr-2 text-right tabular-nums">{row.capacityKva ? `${row.capacityKva.toLocaleString()}kVA` : "-"}</td>
                      <td className="py-2 pr-2 text-right">
                        <NumberInput
                          className="w-20!"
                          min={1}
                          value={sheet.quantity}
                          disabled={disabled}
                          onValueChange={(v) => patch(sheetIndex, { quantity: Math.max(1, Math.round(v)) })}
                        />
                      </td>
                      <td className="py-2 pr-2 text-right tabular-nums">{formatWon(row.material)}</td>
                      <td className="py-2 pr-2 text-right tabular-nums">{formatWon(row.packing)}</td>
                      <td className="py-2 pr-2 text-right tabular-nums">{formatWon(row.logistics)}</td>
                      <td className="py-2 pr-2 text-right tabular-nums">{formatWon(row.outsourcing)}</td>
                      <td className="py-2 pr-2 text-right">
                        <div className="flex flex-col items-end gap-1">
                          <select
                            aria-label="기준 금액 입력 방식"
                            value={base.kind}
                            disabled={disabled}
                            onChange={(e) =>
                              setBase(
                                sheetIndex,
                                e.target.value === "usd"
                                  ? { kind: "usd", usdUnitPrice: krwPerUsd > 0 ? Math.round((res.baseKrw / krwPerUsd) * 100) / 100 : 0 }
                                  : { kind: "krw", krwAmount: Math.round(res.baseKrw) },
                              )
                            }
                            className={`${inputClass} w-40 py-1 text-xs`}
                          >
                            <option value="usd">USD 단가 × 환율</option>
                            <option value="krw">원화 직접 입력</option>
                          </select>
                          {base.kind === "usd" ? (
                            <>
                              <span className="flex items-center gap-1 whitespace-nowrap text-xs text-slate-500">
                                $
                                <NumberInput
                                  className="w-28!"
                                  min={0}
                                  step="0.01"
                                  value={base.usdUnitPrice}
                                  disabled={disabled}
                                  onValueChange={(v) => setBase(sheetIndex, { kind: "usd", usdUnitPrice: Math.max(0, v) })}
                                />
                              </span>
                              <span className="text-xs font-medium tabular-nums text-slate-700">= {won(res.baseKrw)}</span>
                            </>
                          ) : (
                            <>
                              <span className="flex items-center gap-1 whitespace-nowrap text-xs text-slate-500">
                                ₩
                                <NumberInput
                                  className="w-32!"
                                  min={0}
                                  value={base.krwAmount}
                                  disabled={disabled}
                                  onValueChange={(v) => setBase(sheetIndex, { kind: "krw", krwAmount: Math.max(0, v) })}
                                />
                              </span>
                              <span className="text-xs text-slate-400">환율 무관</span>
                            </>
                          )}
                        </div>
                      </td>
                      <td className="py-2 pr-2 text-right tabular-nums" title={formatRatioPct(res.materialRatio)}>
                        {formatRatio(res.materialRatio)}
                        <span className="block text-xs text-slate-400">{formatRatioPct(res.materialRatio)}</span>
                      </td>
                      <td className={`py-2 pr-2 text-right font-medium tabular-nums ${res.unitDiff < 0 ? "text-red-600" : "text-slate-900"}`}>
                        {formatWon(res.unitDiff)}
                      </td>
                      <td className={`py-2 text-right font-semibold tabular-nums ${res.totalDiff < 0 ? "text-red-600" : "text-slate-900"}`}>
                        {formatWon(res.totalDiff)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-slate-50 text-right font-semibold">
                  <td className="py-2 pr-2 text-left">합계</td>
                  <td />
                  <td className="py-2 pr-2 tabular-nums">{result.totals.quantity.toLocaleString()}</td>
                  <td colSpan={4} className="py-2 pr-2 text-xs font-normal text-slate-500">
                    원가 합계 {won(result.totals.totalCost)}
                  </td>
                  <td className="py-2 pr-2 tabular-nums">{won(result.totals.totalBaseKrw)}</td>
                  <td className="py-2 pr-2 tabular-nums">{formatRatio(result.totals.materialRatio)}</td>
                  <td />
                  <td className={`py-2 tabular-nums ${result.totals.totalDiff < 0 ? "text-red-600" : "text-blue-800"}`}>
                    {won(result.totals.totalDiff)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            * 재료비 = BOM 자재비 + 기타 비용. 원가(재료비 · 포장비 · 물류비 · 외주비)는 위 &lsquo;원가 항목&rsquo;에서 수정하면 바로 반영됩니다.
            선적 건당 비용은 수량으로 나눈 1대당 금액입니다. 금액은 원 단위로 표시하지만 계산은 반올림 없이 합니다.
          </p>

          {/* 환율별 비교 */}
          <h3 className="mb-2 mt-6 text-sm font-semibold text-slate-900">환율별 비교</h3>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[40rem] text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-right text-xs text-slate-500">
                  <th className="py-2 pr-2 text-left font-medium">환율</th>
                  {excelIdx.map((sheetIndex, k) => (
                    <th key={sheetIndex} className="py-2 pr-2 font-medium">
                      {rows[k].name}
                      {rows[k].capacityKva ? ` ${rows[k].capacityKva}kVA` : ""}
                      <span className="block font-normal">기준 금액 · 비율 · 단위당 차액</span>
                    </th>
                  ))}
                  <th className="py-2 font-medium">전체 차액 합계</th>
                </tr>
              </thead>
              <tbody>
                {sims.map((sim) => {
                  const current = sim.krwPerUsd === krwPerUsd;
                  return (
                    <tr key={sim.krwPerUsd} className={`border-b border-slate-100 ${current ? "bg-blue-50" : ""}`}>
                      <td className="py-2 pr-2">
                        <button
                          type="button"
                          disabled={disabled}
                          onClick={() => onRateChange(sim.krwPerUsd)}
                          className="font-semibold tabular-nums text-blue-800 hover:underline disabled:no-underline"
                        >
                          {sim.krwPerUsd.toLocaleString()}원
                        </button>
                        {current && (
                          <span className="ml-1">
                            <Badge tone="info">적용 중</Badge>
                          </span>
                        )}
                      </td>
                      {sim.rows.map((r, k) => (
                        <td key={k} className="py-2 pr-2 text-right tabular-nums">
                          <span className="text-slate-500">{won(r.baseKrw)}</span>
                          <span className="text-slate-400"> · {formatRatio(r.materialRatio)} · </span>
                          <span className={r.unitDiff < 0 ? "text-red-600" : "text-slate-900"}>{won(r.unitDiff)}</span>
                          {!r.rateDependent && <span className="block text-xs text-slate-400">원화 직접 입력 — 환율 무관</span>}
                        </td>
                      ))}
                      <td className={`py-2 text-right font-semibold tabular-nums ${sim.totals.totalDiff < 0 ? "text-red-600" : "text-slate-900"}`}>
                        {won(sim.totals.totalDiff)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Card>
  );
}
