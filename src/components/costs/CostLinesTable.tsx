"use client";

import { Fragment } from "react";
import { calcCost, formatMoney, lineAmount, linePerUnit } from "@/lib/quote/calc";
import { inferStage, isLineIncluded, parseIncoterm, stageLabel } from "@/lib/quote/incoterms";
import {
  COST_CATEGORIES,
  LOGISTICS_STAGES,
  type CostCategory,
  type CostLine,
  type Currency,
  type LogisticsStage,
} from "@/lib/quote/types";
import { Button, inputClass, NumberInput } from "@/components/ui";

let idSeq = 0;
export const newLineId = () => `new-${Date.now().toString(36)}-${++idSeq}`;

/**
 * 원가 항목 편집 표. 원가 항목(BOM 자재비, 권선 외주비, …)별로 묶어 보여준다.
 * quantity를 주면 선적 건당 비용을 수량으로 나눈 '1대당' 금액과 주문 합계를 함께 보여준다.
 * incoterms를 주면 그 조건에서 판매자 부담이 아닌 물류비는 흐리게 표시하고 합계에서 뺀다.
 */
export function CostLinesTable({
  lines,
  currency,
  quantity,
  incoterms,
  onChange,
  readOnly = false,
}: {
  lines: CostLine[];
  currency: Currency;
  quantity?: number;
  incoterms?: string | null;
  onChange: (lines: CostLine[]) => void;
  readOnly?: boolean;
}) {
  const q = quantity ?? 1;
  const totals = calcCost({ lines, quantity: q }, incoterms);
  const code = parseIncoterm(incoterms);
  const money = (n: number) => formatMoney(n, currency);

  function update(id: string, patch: Partial<CostLine>) {
    onChange(lines.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  }

  function add(category: CostCategory) {
    onChange([
      ...lines,
      {
        id: newLineId(),
        category,
        name: "",
        spec: "",
        qty: 1,
        unit: category === "logistics" ? "건" : "ea",
        unitCost: 0,
        basis: category === "logistics" ? "order" : "unit",
        stage: null,
      },
    ]);
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[66rem] text-sm">
        <thead>
          <tr className="border-b border-zinc-200 text-left text-xs text-zinc-500 dark:border-zinc-800">
            <th className="py-2 pr-2 font-medium">항목</th>
            <th className="py-2 pr-2 font-medium">사양</th>
            <th className="w-24 py-2 pr-2 text-right font-medium">수량</th>
            <th className="w-16 py-2 pr-2 font-medium">단위</th>
            <th className="w-32 py-2 pr-2 text-right font-medium">단가 ({currency})</th>
            <th className="w-28 py-2 pr-2 font-medium">기준</th>
            <th className="w-44 py-2 pr-2 font-medium">물류 구간</th>
            <th className="w-32 py-2 pr-2 text-right font-medium">1대당</th>
            {!readOnly && <th className="w-8" />}
          </tr>
        </thead>
        <tbody>
          {COST_CATEGORIES.map((cat) => {
            const catLines = lines.filter((l) => l.category === cat.key);
            return (
              <Fragment key={cat.key}>
                <tr className="bg-zinc-50 dark:bg-zinc-950">
                  <td colSpan={7} className="px-2 py-1.5 text-xs font-semibold">
                    {cat.label} <span className="font-normal text-zinc-400">· {cat.hint}</span>
                  </td>
                  <td className="py-1.5 pr-2 text-right text-xs font-semibold tabular-nums">
                    {money(totals.perUnit[cat.key])}
                  </td>
                  {!readOnly && (
                    <td className="text-right">
                      <Button size="sm" variant="ghost" onClick={() => add(cat.key)} title={`${cat.label} 항목 추가`}>
                        +
                      </Button>
                    </td>
                  )}
                </tr>
                {catLines.map((l) => {
                  const included = isLineIncluded(l, incoterms);
                  const guessed = l.category === "logistics" ? inferStage(`${l.name} ${l.spec}`) : null;
                  return (
                    <tr
                      key={l.id}
                      className={`border-b border-zinc-100 dark:border-zinc-800 ${included ? "" : "bg-zinc-50 text-zinc-400 dark:bg-zinc-950"}`}
                    >
                      <td className="py-1 pr-2">
                        <input aria-label="항목명" value={l.name} disabled={readOnly} onChange={(e) => update(l.id, { name: e.target.value })} className={inputClass} />
                      </td>
                      <td className="py-1 pr-2">
                        <input aria-label="사양" value={l.spec} disabled={readOnly} onChange={(e) => update(l.id, { spec: e.target.value })} className={inputClass} />
                      </td>
                      <td className="py-1 pr-2">
                        <NumberInput aria-label="수량" min={0} step="any" value={l.qty} disabled={readOnly} onValueChange={(qty) => update(l.id, { qty })} />
                      </td>
                      <td className="py-1 pr-2">
                        <input aria-label="단위" value={l.unit} disabled={readOnly} onChange={(e) => update(l.id, { unit: e.target.value })} className={inputClass} />
                      </td>
                      <td className="py-1 pr-2">
                        <NumberInput aria-label="단가" min={0} step="any" value={l.unitCost} disabled={readOnly} onValueChange={(unitCost) => update(l.id, { unitCost })} />
                      </td>
                      <td className="py-1 pr-2">
                        <select
                          aria-label="기준"
                          value={l.basis}
                          disabled={readOnly}
                          onChange={(e) => update(l.id, { basis: e.target.value as CostLine["basis"] })}
                          className={inputClass}
                        >
                          <option value="unit">대당</option>
                          <option value="order">선적 건당</option>
                        </select>
                      </td>
                      <td className="py-1 pr-2">
                        {l.category === "logistics" ? (
                          <select
                            aria-label="물류 구간"
                            value={l.stage ?? ""}
                            disabled={readOnly}
                            onChange={(e) => update(l.id, { stage: (e.target.value || null) as LogisticsStage | null })}
                            className={inputClass}
                          >
                            <option value="">자동 ({guessed ? stageLabel(guessed) : "미지정"})</option>
                            {LOGISTICS_STAGES.map((st) => (
                              <option key={st.key} value={st.key}>
                                {st.label}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="text-xs text-zinc-400">—</span>
                        )}
                      </td>
                      <td
                        className="py-1 pr-2 text-right tabular-nums"
                        title={
                          !included
                            ? `${code} 조건에서는 바이어 부담이라 원가에서 제외`
                            : l.basis === "order"
                              ? `건당 ${money(lineAmount(l))} ÷ ${q}대`
                              : undefined
                        }
                      >
                        {included ? money(linePerUnit(l, q)) : <span className="text-xs">제외 ({code})</span>}
                      </td>
                      {!readOnly && (
                        <td className="text-right">
                          <Button
                            size="sm"
                            variant="danger"
                            aria-label="항목 삭제"
                            onClick={() => onChange(lines.filter((x) => x.id !== l.id))}
                          >
                            ×
                          </Button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </Fragment>
            );
          })}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-zinc-300 dark:border-zinc-700">
            <td colSpan={7} className="py-2 pr-2 text-right font-semibold">
              단위당 총원가
            </td>
            <td className="py-2 pr-2 text-right font-bold tabular-nums">{money(totals.unitCost)}</td>
            {!readOnly && <td />}
          </tr>
          {quantity !== undefined && (
            <tr>
              <td colSpan={7} className="pr-2 text-right text-zinc-500">
                주문 총원가 ({q.toLocaleString()}대)
              </td>
              <td className="pr-2 text-right tabular-nums text-zinc-500">{money(totals.orderCost)}</td>
              {!readOnly && <td />}
            </tr>
          )}
          {totals.excludedOrder > 0 && (
            <tr>
              <td colSpan={7} className="pr-2 text-right text-xs text-zinc-400">
                {code} 조건이라 원가에서 제외한 물류비 (주문 전체)
              </td>
              <td className="pr-2 text-right text-xs tabular-nums text-zinc-400">{money(totals.excludedOrder)}</td>
              {!readOnly && <td />}
            </tr>
          )}
        </tfoot>
      </table>
    </div>
  );
}
