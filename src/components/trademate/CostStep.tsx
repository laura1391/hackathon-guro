"use client";

import { Fragment } from "react";
import type { ProductSpec, RfqAnalysis } from "@/lib/rfq/schema";
import { getCostTable } from "@/lib/quote/cost-tables";
import { calcQuote, formatKrw, incotermsNeedsFreight, lineAmount, linePerUnit } from "@/lib/quote/calc";
import { rankCostTables } from "@/lib/quote/match";
import { COST_CATEGORIES, type CostCategory, type CostLine, type CostSheet } from "@/lib/quote/types";
import { linesFromTable, newLineId } from "./sheets";
import { Badge, Button, Card, inputClass, Notice, NumberInput } from "./ui";

export function CostStep({
  spec,
  sheets,
  onSheetsChange,
  onBack,
  onNext,
}: {
  spec: RfqAnalysis;
  sheets: CostSheet[];
  onSheetsChange: (sheets: CostSheet[]) => void;
  onBack: () => void;
  onNext: () => void;
}) {
  const incoterms = spec.commercial.incoterms.value;

  function updateSheet(index: number, patch: Partial<CostSheet>) {
    onSheetsChange(sheets.map((s, i) => (i === index ? { ...s, ...patch } : s)));
  }

  return (
    <div className="space-y-6">
      <Notice>
        시연용 샘플 원가표(가상 데이터)를 사용 중입니다. 금액 단위는 원(KRW)이며, 모든 항목은 직접 수정할 수 있습니다.
      </Notice>

      {spec.products.map((product, index) => {
        const sheet = sheets[index];
        if (!sheet) return null;
        return (
          <ProductCostCard
            key={index}
            index={index}
            total={spec.products.length}
            product={product}
            sheet={sheet}
            incoterms={incoterms}
            onChange={(patch) => updateSheet(index, patch)}
          />
        );
      })}

      <div className="flex flex-wrap justify-between gap-2">
        <Button onClick={onBack}>← 회신 이메일</Button>
        <Button variant="primary" onClick={onNext}>
          다음: 단가 · 마진 산출
        </Button>
      </div>
    </div>
  );
}

function ProductCostCard({
  index,
  total,
  product,
  sheet,
  incoterms,
  onChange,
}: {
  index: number;
  total: number;
  product: ProductSpec;
  sheet: CostSheet;
  incoterms: string | null;
  onChange: (patch: Partial<CostSheet>) => void;
}) {
  const ranked = rankCostTables(product);
  const selected = ranked.find((m) => m.table.id === sheet.tableId);
  const table = sheet.tableId ? getCostTable(sheet.tableId) : undefined;
  const calc = calcQuote(sheet, 1); // 원가만 사용 (환율 무관)
  const unpricedFreight = incotermsNeedsFreight(incoterms) && sheet.lines.some(
    (l) => l.category === "logistics" && l.unitCost === 0,
  );

  const specSummary = [
    product.product_type.value,
    product.capacity.value,
    product.primary_voltage.value && product.secondary_voltage.value
      ? `${product.primary_voltage.value} / ${product.secondary_voltage.value}`
      : null,
    product.winding_material.value,
    product.cooling.value,
    product.loop_radial.value,
  ]
    .filter(Boolean)
    .join(" · ");

  function updateLine(id: string, patch: Partial<CostLine>) {
    onChange({ lines: sheet.lines.map((l) => (l.id === id ? { ...l, ...patch } : l)) });
  }

  function addLine(category: CostCategory) {
    onChange({
      lines: [
        ...sheet.lines,
        { id: newLineId(), category, name: "", spec: "", qty: 1, unit: "ea", unitCost: 0, basis: category === "logistics" ? "order" : "unit" },
      ],
    });
  }

  function loadTable(tableId: string | null) {
    onChange({ tableId, lines: linesFromTable(tableId, incoterms) });
  }

  return (
    <Card
      title={`4. 원가 계산${total > 1 ? ` — 제품 ${index + 1}` : ""}`}
      description={specSummary || "사양 정보 없음"}
    >
      {/* 기능 5. 제품별 기존 원가표 불러오기 */}
      <div className="grid gap-4 rounded-md bg-zinc-50 p-4 sm:grid-cols-[1fr_10rem] dark:bg-zinc-950">
        <div>
          <label className="text-xs font-medium text-zinc-500" htmlFor={`table-${index}`}>
            기존 원가표 (BOM)
          </label>
          <div className="mt-1 flex gap-2">
            <select
              id={`table-${index}`}
              value={sheet.tableId ?? ""}
              onChange={(e) => {
                if (confirm("원가표를 바꾸면 지금까지 수정한 원가 항목이 초기화됩니다. 계속할까요?")) {
                  loadTable(e.target.value || null);
                }
              }}
              className={inputClass}
            >
              <option value="">원가표 없이 직접 입력</option>
              {ranked.map((m, i) => (
                <option key={m.table.id} value={m.table.id}>
                  {i === 0 && m.score > 0 ? "★ " : ""}
                  {m.table.name}
                </option>
              ))}
            </select>
            <Button
              size="sm"
              onClick={() => {
                if (confirm("원가표의 원래 값으로 되돌릴까요? 수정한 내용은 사라집니다.")) loadTable(sheet.tableId);
              }}
              title="선택한 원가표의 원래 값으로 되돌리기"
            >
              초기화
            </Button>
          </div>
          {selected ? (
            <div className="mt-2 flex flex-wrap gap-1">
              {selected.reasons.map((r) => (
                <Badge key={r.text} tone={r.ok ? "ok" : "missing"}>
                  {r.ok ? "✓" : "≠"} {r.text}
                </Badge>
              ))}
              {table && <span className="text-xs text-zinc-500">· 원가 기준일 {table.updatedAt}</span>}
            </div>
          ) : (
            <p className="mt-2 text-xs text-orange-700 dark:text-orange-300">
              사양과 일치하는 원가표가 없습니다. 비슷한 원가표를 고르거나 항목을 직접 입력하세요.
            </p>
          )}
        </div>
        <label className="text-xs font-medium text-zinc-500">
          주문 수량
          <NumberInput
            className="mt-1"
            min={1}
            value={sheet.quantity}
            onValueChange={(v) => onChange({ quantity: Math.max(1, Math.round(v)) })}
          />
          <span className="mt-1 block font-normal">사양: {product.quantity.value ?? "정보 없음"}</span>
        </label>
      </div>

      {unpricedFreight && (
        <div className="mt-4">
          <Notice>
            인코텀즈가 {incoterms}이므로 해상운임{/CIF|CIP/i.test(incoterms ?? "") ? "·보험료" : ""}가 원가에
            포함되어야 합니다. 물류비 항목에 포워더 견적을 입력하세요.
          </Notice>
        </div>
      )}

      {/* 기능 6. 원가 항목 수정 및 자동 계산 */}
      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[56rem] text-sm">
          <thead>
            <tr className="border-b border-zinc-200 text-left text-xs text-zinc-500 dark:border-zinc-800">
              <th className="py-2 pr-2 font-medium">항목</th>
              <th className="py-2 pr-2 font-medium">사양</th>
              <th className="w-24 py-2 pr-2 text-right font-medium">수량</th>
              <th className="w-16 py-2 pr-2 font-medium">단위</th>
              <th className="w-32 py-2 pr-2 text-right font-medium">단가 (원)</th>
              <th className="w-24 py-2 pr-2 font-medium">기준</th>
              <th className="w-32 py-2 pr-2 text-right font-medium">1대당 (원)</th>
              <th className="w-8" />
            </tr>
          </thead>
          <tbody>
            {COST_CATEGORIES.map((cat) => {
              const lines = sheet.lines.filter((l) => l.category === cat.key);
              return (
                <Fragment key={cat.key}>
                  <tr className="bg-zinc-50 dark:bg-zinc-950">
                    <td colSpan={6} className="px-2 py-1.5 text-xs font-semibold">
                      {cat.label}
                    </td>
                    <td className="py-1.5 pr-2 text-right text-xs font-semibold tabular-nums">
                      {formatKrw(calc.byCategory[cat.key])}
                    </td>
                    <td className="text-right">
                      <Button size="sm" variant="ghost" onClick={() => addLine(cat.key)} title={`${cat.label} 항목 추가`}>
                        +
                      </Button>
                    </td>
                  </tr>
                  {lines.map((l) => (
                    <tr key={l.id} className="border-b border-zinc-100 dark:border-zinc-800">
                      <td className="py-1 pr-2">
                        <input aria-label="항목명" value={l.name} onChange={(e) => updateLine(l.id, { name: e.target.value })} className={inputClass} />
                      </td>
                      <td className="py-1 pr-2">
                        <input aria-label="사양" value={l.spec} onChange={(e) => updateLine(l.id, { spec: e.target.value })} className={inputClass} />
                      </td>
                      <td className="py-1 pr-2">
                        <NumberInput aria-label="수량" min={0} step="any" value={l.qty} onValueChange={(qty) => updateLine(l.id, { qty })} />
                      </td>
                      <td className="py-1 pr-2">
                        <input aria-label="단위" value={l.unit} onChange={(e) => updateLine(l.id, { unit: e.target.value })} className={inputClass} />
                      </td>
                      <td className="py-1 pr-2">
                        <NumberInput aria-label="단가" min={0} step="any" value={l.unitCost} onValueChange={(unitCost) => updateLine(l.id, { unitCost })} />
                      </td>
                      <td className="py-1 pr-2">
                        <select
                          aria-label="기준"
                          value={l.basis}
                          onChange={(e) => updateLine(l.id, { basis: e.target.value as CostLine["basis"] })}
                          className={inputClass}
                        >
                          <option value="unit">대당</option>
                          <option value="order">주문당</option>
                        </select>
                      </td>
                      <td
                        className="py-1 pr-2 text-right tabular-nums"
                        title={l.basis === "order" ? `주문 금액 ${formatKrw(lineAmount(l))} ÷ ${sheet.quantity}대` : undefined}
                      >
                        {formatKrw(linePerUnit(l, sheet.quantity))}
                      </td>
                      <td className="text-right">
                        <Button
                          size="sm"
                          variant="danger"
                          aria-label="항목 삭제"
                          onClick={() => onChange({ lines: sheet.lines.filter((x) => x.id !== l.id) })}
                        >
                          ×
                        </Button>
                      </td>
                    </tr>
                  ))}
                </Fragment>
              );
            })}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-zinc-300 dark:border-zinc-700">
              <td colSpan={6} className="py-2 pr-2 text-right font-semibold">
                1대당 총원가
              </td>
              <td className="py-2 pr-2 text-right font-bold tabular-nums">{formatKrw(calc.unitCostKrw)}</td>
              <td />
            </tr>
            <tr>
              <td colSpan={6} className="pr-2 text-right text-zinc-500">
                주문 총원가 ({sheet.quantity.toLocaleString()}대)
              </td>
              <td className="pr-2 text-right tabular-nums text-zinc-500">{formatKrw(calc.totalCostKrw)}</td>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>
    </Card>
  );
}
