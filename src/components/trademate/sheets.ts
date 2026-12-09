import type { ProductSpec, RfqAnalysis } from "@/lib/rfq/schema";
import { incotermStages, lineStage, parseIncoterm, stageLabel } from "@/lib/quote/incoterms";
import { parseQuantity, rankCostTables } from "@/lib/quote/match";
import { LOGISTICS_STAGES, type CostLine, type CostSheet, type CostTemplate } from "@/lib/quote/types";
import { newLineId } from "@/components/costs/CostLinesTable";

export const DEFAULT_PRICING_PCT = 15;

/**
 * 기준 원가표의 항목을 견적용 사본으로 복사한다.
 * 줄 id는 그대로 유지해, 나중에 '기준 원가표에 반영'할 때 어떤 줄이 바뀌었는지 비교할 수 있게 한다.
 * 견적에서 아무리 수정해도 이 사본만 바뀌고 기준 원가표는 그대로다 (spec 4-3).
 *
 * 인코텀즈상 판매자가 부담해야 하는 물류 구간(예: CIF의 해상운임·보험)이 원가표에 없으면
 * 금액 0인 빈 줄을 추가해 입력을 요청한다 — 금액을 임의로 추정하지 않는다 (spec 5-3).
 */
export function linesFromTemplate(template: CostTemplate | undefined, incoterms: string | null): CostLine[] {
  const lines = (template?.lines ?? []).map((l) => ({ ...l }));
  const code = parseIncoterm(incoterms);
  for (const stage of incotermStages(incoterms) ?? []) {
    if (lines.some((l) => lineStage(l) === stage)) continue;
    const hint = LOGISTICS_STAGES.find((s) => s.key === stage)!.hint;
    lines.push({
      id: newLineId(),
      category: "logistics",
      name: stageLabel(stage),
      spec: `${code} 포함 · ${hint} — 견적 금액 입력 필요`,
      qty: 1,
      unit: "건",
      unitCost: 0,
      basis: "order",
      stage,
    });
  }
  return lines;
}

/** 원가표를 (다시) 불러올 때 시트에서 바뀌는 부분 */
export function sheetFromTemplate(
  template: CostTemplate | undefined,
  incoterms: string | null,
): Pick<CostSheet, "templateId" | "templateUpdatedAt" | "currency" | "lines"> {
  return {
    templateId: template?.id ?? null,
    templateUpdatedAt: template?.updatedAt ?? null,
    currency: template?.currency ?? "KRW",
    lines: linesFromTemplate(template, incoterms),
  };
}

export function createSheet(product: ProductSpec, incoterms: string | null, templates: CostTemplate[]): CostSheet {
  const best = rankCostTables(product, templates)[0];
  const template = best && best.score > 0 ? best.table : undefined;
  return {
    ...sheetFromTemplate(template, incoterms),
    quantity: parseQuantity(product.quantity.value) ?? 1,
    pricingMethod: "margin",
    pricingPct: DEFAULT_PRICING_PCT,
    unitPriceOverride: null,
  };
}

export function createInitialSheets(spec: RfqAnalysis, templates: CostTemplate[]): CostSheet[] {
  return spec.products.map((p) => createSheet(p, spec.commercial.incoterms.value, templates));
}
