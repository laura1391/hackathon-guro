import { COST_CATEGORIES, type CostCategory, type CostLine, type CostSheet } from "./types";

/** 한 줄의 금액 (KRW) */
export function lineAmount(line: CostLine): number {
  return line.qty * line.unitCost;
}

/** 한 줄이 제품 1대 원가에 기여하는 금액 (KRW) */
export function linePerUnit(line: CostLine, quantity: number): number {
  const amount = lineAmount(line);
  return line.basis === "order" ? amount / Math.max(quantity, 1) : amount;
}

export type QuoteCalc = {
  byCategory: Record<CostCategory, number>; // 1대당 KRW
  unitCostKrw: number; // 1대당 총원가
  unitPriceKrw: number; // 1대당 견적가 (KRW 환산)
  unitPriceUsd: number; // 1대당 견적 단가 (USD)
  totalUsd: number;
  totalCostKrw: number;
  marginKrwPerUnit: number;
  marginPct: number; // 실제 마진율 (판매가 기준, %)
  isOverridden: boolean;
};

/**
 * 원가 → 견적 단가 계산.
 * 마진율은 판매가 기준: 단가 = 원가 ÷ (1 − 마진율)
 * USD 단가는 1달러 단위로 올림. 사용자가 단가를 직접 정하면 그 값으로 실제 마진율을 역산.
 */
export function calcQuote(sheet: CostSheet, krwPerUsd: number): QuoteCalc {
  const quantity = Math.max(sheet.quantity, 1);
  const byCategory = Object.fromEntries(COST_CATEGORIES.map((c) => [c.key, 0])) as Record<CostCategory, number>;
  for (const line of sheet.lines) {
    byCategory[line.category] += linePerUnit(line, quantity);
  }
  const unitCostKrw = Object.values(byCategory).reduce((a, b) => a + b, 0);

  const margin = Math.min(Math.max(sheet.marginPct, 0), 95) / 100;
  const computedUsd = krwPerUsd > 0 ? Math.ceil(unitCostKrw / (1 - margin) / krwPerUsd) : 0;
  const isOverridden = sheet.unitPriceUsdOverride !== null && sheet.unitPriceUsdOverride > 0;
  const unitPriceUsd = isOverridden ? sheet.unitPriceUsdOverride! : computedUsd;
  const unitPriceKrw = unitPriceUsd * krwPerUsd;
  const marginKrwPerUnit = unitPriceKrw - unitCostKrw;

  return {
    byCategory,
    unitCostKrw,
    unitPriceKrw,
    unitPriceUsd,
    totalUsd: unitPriceUsd * quantity,
    totalCostKrw: unitCostKrw * quantity,
    marginKrwPerUnit,
    marginPct: unitPriceKrw > 0 ? (marginKrwPerUnit / unitPriceKrw) * 100 : 0,
    isOverridden,
  };
}

/** CIF/CFR 등 해상운임이 포함되는 조건인지 */
export function incotermsNeedsFreight(incoterms: string | null): boolean {
  if (!incoterms) return false;
  return /\b(CFR|CIF|CPT|CIP|DAP|DPU|DDP)\b/i.test(incoterms);
}

export function incotermsNeedsInsurance(incoterms: string | null): boolean {
  if (!incoterms) return false;
  return /\b(CIF|CIP)\b/i.test(incoterms);
}

export const formatKrw = (n: number) => `₩${Math.round(n).toLocaleString("ko-KR")}`;
export const formatUsd = (n: number) =>
  `US$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
