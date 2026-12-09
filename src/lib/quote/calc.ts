import { incotermStages, isLineIncluded, lineStage, parseIncoterm, stageLabel } from "./incoterms";
import { baseAmountKrw, type BaseAmount } from "./excel-calc";
import { COST_CATEGORIES, type CostCategory, type CostLine, type CostSheet, type Currency } from "./types";

/** 한 줄의 금액 (시트 통화) */
export function lineAmount(line: CostLine): number {
  return line.qty * line.unitCost;
}

/** 한 줄이 제품 1대 원가에 기여하는 금액 (시트 통화) — 선적 건당 비용은 주문 수량으로 배분 */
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
  /** 인코텀즈 범위 밖이라 원가에서 뺀 물류비 (주문 전체) */
  excludedOrder: number;
};

/**
 * 원가 합계 (시트 통화).
 * incoterms를 주면 그 조건의 판매자 부담 범위 밖 물류비는 제외한다 (spec 5-3).
 */
export function calcCost(sheet: Pick<CostSheet, "lines" | "quantity">, incoterms?: string | null): CostTotals {
  const quantity = Math.max(sheet.quantity, 1);
  const perUnit = emptyByCategory();
  const order = emptyByCategory();
  let excludedOrder = 0;
  for (const line of sheet.lines) {
    if (!isLineIncluded(line, incoterms)) {
      excludedOrder += lineOrderTotal(line, quantity);
      continue;
    }
    perUnit[line.category] += linePerUnit(line, quantity);
    order[line.category] += lineOrderTotal(line, quantity);
  }
  const sum = (r: Record<CostCategory, number>) => Object.values(r).reduce((a, b) => a + b, 0);
  return { perUnit, order, unitCost: sum(perUnit), orderCost: sum(order), excludedOrder };
}

export type QuoteOptions = {
  krwPerUsd: number;
  /** 견적서 통화 */
  quoteCurrency: Currency;
  incoterms: string | null;
};

export type QuoteCalc = CostTotals & {
  /** 원가표(시트) 통화 */
  currency: Currency;
  quoteCurrency: Currency;
  unitCostKrw: number;
  totalCostKrw: number;
  /** 1대당 원가 (견적 통화) */
  unitCostQuote: number;
  unitPrice: number; // 1대당 견적 단가 (견적 통화)
  unitPriceKrw: number;
  total: number; // 총 견적금액 = 견적 단가 × 주문 수량
  marginKrwPerUnit: number;
  marginPct: number; // 매출총이익률 = 이익 ÷ 판매가
  markupPct: number; // 원가 가산율 = 이익 ÷ 원가
  isOverridden: boolean;
};

/** 통화 간 환산 */
export function convert(amount: number, from: Currency, to: Currency, krwPerUsd: number): number {
  if (from === to) return amount;
  if (krwPerUsd <= 0) return 0;
  return from === "USD" ? amount * krwPerUsd : amount / krwPerUsd;
}

/** 견적 단가 올림 단위: USD 1달러, KRW 1,000원 */
export const PRICE_STEP: Record<Currency, number> = { USD: 1, KRW: 1000 };

/**
 * 원가 → 견적 단가 계산 (spec 5-2).
 * - Gross Margin: 판매 단가 = 단위당 원가 ÷ (1 − 목표 마진율)
 * - Markup:       판매 단가 = 단위당 원가 × (1 + 가산율)
 * 단가는 견적 통화의 올림 단위로 올림. 사용자가 단가를 직접 정하면 그 값으로 마진율을 역산한다.
 */
export function calcQuote(sheet: CostSheet, { krwPerUsd, quoteCurrency, incoterms }: QuoteOptions): QuoteCalc {
  const totals = calcCost(sheet, incoterms);
  const quantity = Math.max(sheet.quantity, 1);
  const unitCostKrw = convert(totals.unitCost, sheet.currency, "KRW", krwPerUsd);
  const unitCostQuote = convert(totals.unitCost, sheet.currency, quoteCurrency, krwPerUsd);

  const pct = Math.max(sheet.pricingPct, 0) / 100;
  const target = sheet.pricingMethod === "margin" ? unitCostQuote / (1 - Math.min(pct, 0.95)) : unitCostQuote * (1 + pct);
  const step = PRICE_STEP[quoteCurrency];
  // 부동소수 오차로 한 단계 더 올라가지 않도록 아주 작은 값을 뺀 뒤 올림
  const computed = Math.ceil(target / step - 1e-9) * step;

  let isOverridden = sheet.unitPriceOverride !== null && sheet.unitPriceOverride > 0;
  let unitPrice = isOverridden ? sheet.unitPriceOverride! : computed;
  if (sheet.pricingMethod === "excel") {
    // 회사 엑셀 방식: 판매 단가 = USD 기준 금액 그대로 (마진 = 차액). 올림하지 않는다.
    isOverridden = false;
    unitPrice = excelUnitPrice(sheet.excelBase ?? null, quoteCurrency, krwPerUsd);
  }
  const unitPriceKrw = convert(unitPrice, quoteCurrency, "KRW", krwPerUsd);
  const marginKrwPerUnit = unitPriceKrw - unitCostKrw;

  return {
    ...totals,
    currency: sheet.currency,
    quoteCurrency,
    unitCostKrw,
    totalCostKrw: convert(totals.orderCost, sheet.currency, "KRW", krwPerUsd),
    unitCostQuote,
    unitPrice,
    unitPriceKrw,
    total: unitPrice * quantity,
    marginKrwPerUnit,
    marginPct: unitPriceKrw > 0 ? (marginKrwPerUnit / unitPriceKrw) * 100 : 0,
    markupPct: unitCostKrw > 0 ? (marginKrwPerUnit / unitCostKrw) * 100 : 0,
    isOverridden,
  };
}

/**
 * 엑셀 방식의 견적 단가 (견적 통화).
 * USD 단가로 정했고 견적 통화도 USD면 그 단가 그대로, 그 밖에는 원화 기준 금액을 견적 통화로 환산한다
 * (USD는 센트 단위로 반올림 — 견적서 표기 단위).
 */
export function excelUnitPrice(base: BaseAmount | null, quoteCurrency: Currency, krwPerUsd: number): number {
  if (!base) return 0;
  if (base.kind === "usd" && quoteCurrency === "USD") return base.usdUnitPrice;
  const krw = baseAmountKrw(base, krwPerUsd);
  if (quoteCurrency === "KRW") return krw;
  return krwPerUsd > 0 ? Math.round((krw / krwPerUsd) * 100) / 100 : 0;
}

export type CostWarning = { level: "warn" | "info"; text: string };

/** 원가 누락 항목 경고 (spec 5-3). 없는 물류비는 추정하지 않고 입력을 요청한다. */
export function costWarnings(sheet: Pick<CostSheet, "lines">, incoterms: string | null): CostWarning[] {
  const warnings: CostWarning[] = [];
  const included = sheet.lines.filter((l) => isLineIncluded(l, incoterms));

  for (const cat of COST_CATEGORIES) {
    if (cat.key === "logistics" || cat.key === "other") continue;
    const sum = included.filter((l) => l.category === cat.key).reduce((s, l) => s + lineAmount(l), 0);
    if (sum <= 0) warnings.push({ level: "warn", text: `${cat.label}가 입력되지 않았습니다.` });
  }

  for (const l of included) {
    if (l.category === "logistics") continue;
    if (lineAmount(l) <= 0 && (l.name.trim() || l.unitCost > 0)) {
      warnings.push({ level: "warn", text: `'${l.name || "(이름 없음)"}' 금액이 0입니다. 수량과 단가를 확인하세요.` });
    }
  }

  const code = parseIncoterm(incoterms);
  const stages = incotermStages(incoterms);
  if (!code) {
    warnings.push({ level: "info", text: "인코텀즈가 정해지지 않아 입력된 물류비를 모두 원가에 포함했습니다." });
  }
  for (const stage of stages ?? []) {
    const amount = included.filter((l) => lineStage(l) === stage).reduce((s, l) => s + lineAmount(l), 0);
    if (amount <= 0) {
      warnings.push({
        level: "warn",
        text: `${code} 조건에 포함되는 ${stageLabel(stage)} 금액이 없습니다. 운송사·포워더 견적 금액을 입력하세요 (임의로 추정하지 않습니다).`,
      });
    }
  }
  for (const l of sheet.lines) {
    if (l.category === "logistics" && !lineStage(l) && code) {
      warnings.push({
        level: "info",
        text: `물류비 '${l.name || "(이름 없음)"}'의 구간이 지정되지 않아 ${code} 조건과 관계없이 포함했습니다.`,
      });
    }
  }
  return warnings;
}

export const formatKrw = (n: number) => `₩${Math.round(n).toLocaleString("ko-KR")}`;
export const formatUsd = (n: number) =>
  `US$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const formatMoney = (n: number, currency: Currency) => (currency === "USD" ? formatUsd(n) : formatKrw(n));
