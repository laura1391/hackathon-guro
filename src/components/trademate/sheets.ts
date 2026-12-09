import type { ProductSpec, RfqAnalysis } from "@/lib/rfq/schema";
import { incotermsNeedsFreight, incotermsNeedsInsurance } from "@/lib/quote/calc";
import { parseQuantity, rankCostTables } from "@/lib/quote/match";
import type { CostLine, CostSheet, CostTemplate } from "@/lib/quote/types";
import { newLineId } from "@/components/costs/CostLinesTable";

export const DEFAULT_PRICING_PCT = 15;

/**
 * 기준 원가표의 항목을 견적용 사본으로 복사한다.
 * 줄 id는 그대로 유지해, 나중에 '기준 원가표에 반영'할 때 어떤 줄이 바뀌었는지 비교할 수 있게 한다.
 * 견적에서 아무리 수정해도 이 사본만 바뀌고 기준 원가표는 그대로다 (spec 4-3).
 */
export function linesFromTemplate(template: CostTemplate | undefined, incoterms: string | null): CostLine[] {
  const lines = (template?.lines ?? []).map((l) => ({ ...l }));
  if (incotermsNeedsFreight(incoterms) && !lines.some((l) => /해상운임|ocean freight/i.test(l.name))) {
    lines.push({
      id: newLineId(),
      category: "logistics",
      name: "해상운임",
      spec: `${incoterms} — 포워더 견적 입력 필요`,
      qty: 1,
      unit: "건",
      unitCost: 0,
      basis: "order",
    });
  }
  if (incotermsNeedsInsurance(incoterms) && !lines.some((l) => /보험/i.test(l.name))) {
    lines.push({
      id: newLineId(),
      category: "logistics",
      name: "적하보험료",
      spec: "CIF 금액의 110% 기준",
      qty: 1,
      unit: "건",
      unitCost: 0,
      basis: "order",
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
    unitPriceUsdOverride: null,
  };
}

export function createInitialSheets(spec: RfqAnalysis, templates: CostTemplate[]): CostSheet[] {
  return spec.products.map((p) => createSheet(p, spec.commercial.incoterms.value, templates));
}
