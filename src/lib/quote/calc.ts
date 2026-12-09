import { COST_CATEGORIES, type CostCategory, type CostLine, type CostSheet, type Currency } from "./types";

/** 한 줄의 금액 (시트 통화) */
export function lineAmount(line: CostLine): number {
  return line.qty * line.unitCost;
}

/** 한 줄이 제품 1대 원가에 기여하는 금액 (시트 통화) */
export function linePerUnit(line: CostLine, quantity: number): number {
  const amount = lineAmount(line);
  return line.basis === "order" ? amount / Math.max(quantity, 1) : amount;
}

/** 한 줄이 주문 전체 원가에 기여하는 금액 (시트 통화) — spec 5-2: 단가 × 제품 수량, 선적 건당 비용은 그대로 */
export function lineOrderTotal(line: CostLine, quantity: number): number {
  const amount = lineAmount(line);
  return line.basis === "order" ? amount : amount * Math.max(quantity, 1);
}

const emptyByCategory = () =>
  Object.fromEntries(COST_CATEGORIES.map((c) => [c.key, 0])) as Record<CostCategory, number>;

export type CostTotals = {
  perUnit: Record<CostCategory, number>;
  order: Record<CostCategory, number>;
  unitCost: number; // 단위당 총원가
  orderCost: number; // 주문 총원가
};

/** 원가 합계 (시트 통화) */
export function calcCost(sheet: Pick<CostSheet, "lines" | "quantity">): CostTotals {
  const quantity = Math.max(sheet.quantity, 1);
  const perUnit = emptyByCategory();
  const order = emptyByCategory();
  for (const line of sheet.lines) {
    perUnit[line.category] += linePerUnit(line, quantity);
    order[line.category] += lineOrderTotal(line, quantity);
  }
  const sum = (r: Record<CostCategory, number>) => Object.values(r).reduce((a, b) => a + b, 0);
  return { perUnit, order, unitCost: sum(perUnit), orderCost: sum(order) };
}

export type QuoteCalc = CostTotals & {
  currency: Currency;
  unitCostKrw: number;
  totalCostKrw: number;
  unitPriceUsd: number; // 1대당 견적 단가
  unitPriceKrw: number;
  totalUsd: number; // 총 견적금액 = 견적 단가 × 주문 수량
  marginKrwPerUnit: number;
  marginPct: number; // 매출총이익률 = 이익 ÷ 판매가
  markupPct: number; // 원가 가산율 = 이익 ÷ 원가
  isOverridden: boolean;
};

/**
 * 원가 → 견적 단가 계산 (spec 5-2).
 * - Gross Margin: 판매 단가 = 단위당 원가 ÷ (1 − 목표 마진율)
 * - Markup:       판매 단가 = 단위당 원가 × (1 + 가산율)
 * USD 단가는 1달러 단위 올림. 사용자가 단가를 직접 정하면 그 값으로 마진율을 역산한다.
 */
export function calcQuote(sheet: CostSheet, krwPerUsd: number): QuoteCalc {
  const totals = calcCost(sheet);
  const quantity = Math.max(sheet.quantity, 1);
  const toKrw = sheet.currency === "USD" ? krwPerUsd : 1;
  const unitCostKrw = totals.unitCost * toKrw;

  const pct = Math.max(sheet.pricingPct, 0) / 100;
  const unitPriceKrwTarget =
    sheet.pricingMethod === "margin" ? unitCostKrw / (1 - Math.min(pct, 0.95)) : unitCostKrw * (1 + pct);
  const computedUsd = krwPerUsd > 0 ? Math.ceil(unitPriceKrwTarget / krwPerUsd) : 0;

  const isOverridden = sheet.unitPriceUsdOverride !== null && sheet.unitPriceUsdOverride > 0;
  const unitPriceUsd = isOverridden ? sheet.unitPriceUsdOverride! : computedUsd;
  const unitPriceKrw = unitPriceUsd * krwPerUsd;
  const marginKrwPerUnit = unitPriceKrw - unitCostKrw;

  return {
    ...totals,
    currency: sheet.currency,
    unitCostKrw,
    totalCostKrw: unitCostKrw * quantity,
    unitPriceUsd,
    unitPriceKrw,
    totalUsd: unitPriceUsd * quantity,
    marginKrwPerUnit,
    marginPct: unitPriceKrw > 0 ? (marginKrwPerUnit / unitPriceKrw) * 100 : 0,
    markupPct: unitCostKrw > 0 ? (marginKrwPerUnit / unitCostKrw) * 100 : 0,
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
export const formatMoney = (n: number, currency: Currency) => (currency === "USD" ? formatUsd(n) : formatKrw(n));
