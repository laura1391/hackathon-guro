import type { ProductSpec, RfqAnalysis } from "@/lib/rfq/schema";
import { getCostTable } from "@/lib/quote/cost-tables";
import { incotermsNeedsFreight, incotermsNeedsInsurance } from "@/lib/quote/calc";
import { parseQuantity, rankCostTables } from "@/lib/quote/match";
import type { CostLine, CostSheet } from "@/lib/quote/types";

export const DEFAULT_MARGIN_PCT = 15;

let idSeq = 0;
export const newLineId = () => `line-${Date.now().toString(36)}-${++idSeq}`;

/** 원가표의 항목을 복사하고, 인코텀즈에 따라 해상운임·보험료 항목을 추가 */
export function linesFromTable(tableId: string | null, incoterms: string | null): CostLine[] {
  const table = tableId ? getCostTable(tableId) : undefined;
  const lines = (table?.lines ?? []).map((l) => ({ ...l, id: newLineId() }));
  if (incotermsNeedsFreight(incoterms)) {
    lines.push({
      id: newLineId(),
      category: "logistics",
      name: "해상운임",
      spec: `${incoterms} — 포워더 견적 입력 필요`,
      qty: 1,
      unit: "order",
      unitCost: 0,
      basis: "order",
    });
  }
  if (incotermsNeedsInsurance(incoterms)) {
    lines.push({
      id: newLineId(),
      category: "logistics",
      name: "적하보험료",
      spec: "CIF 금액의 110% 기준",
      qty: 1,
      unit: "order",
      unitCost: 0,
      basis: "order",
    });
  }
  return lines;
}

export function createSheet(product: ProductSpec, incoterms: string | null): CostSheet {
  const best = rankCostTables(product)[0];
  const tableId = best && best.score > 0 ? best.table.id : null;
  return {
    tableId,
    quantity: parseQuantity(product.quantity.value) ?? 1,
    lines: linesFromTable(tableId, incoterms),
    marginPct: DEFAULT_MARGIN_PCT,
    unitPriceUsdOverride: null,
  };
}

export function createInitialSheets(spec: RfqAnalysis): CostSheet[] {
  return spec.products.map((p) => createSheet(p, spec.commercial.incoterms.value));
}
