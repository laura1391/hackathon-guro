/**
 * 회사 엑셀 견적 계산 방식 (spec 10 "기존 원가 자동화 기능 수정 요청")
 *
 * 기존 Gross Margin / Markup 계산(calc.ts)과 별개의 순수 계산 함수. AI는 관여하지 않는다.
 *
 *   USD 기준 금액(원)  = USD 단가 × 환율          (기준이 'usd'일 때)
 *                      = 입력한 원화 금액 그대로   (기준이 'krw'일 때 — 환율을 다시 곱하지 않는다)
 *   재료비 비율        = 재료비 ÷ USD 기준 금액
 *   단위당 차액        = USD 기준 금액 − 재료비 − 포장비 − 물류비 − 외주비
 *   차액 합계          = 단위당 차액 × 수량
 *
 * 반올림 · 절사는 하지 않는다. 계산은 입력값의 전체 정밀도로 하고, 반올림은 화면 · PDF 표시에서만 한다.
 * (엑셀도 셀 표시 형식만 반올림하고 계산은 전체 정밀도로 한다 — 1600kVA 차액 합계 8원 차이의 원인)
 */

export const SIMULATION_RATES = [1150, 1200, 1250, 1300, 1350] as const;

/** USD 기준 금액을 어떻게 정하는지 — 입력값을 분리해 환율을 두 번 곱하지 않도록 한다 */
export type BaseAmount =
  | { kind: "usd"; usdUnitPrice: number } // USD 판매 단가 → × 환율로 원화 환산
  | { kind: "krw"; krwAmount: number }; // 이미 원화로 정해진 기준 금액 (환율과 무관)

export type ExcelQuoteRow = {
  name: string; // 제품명 (예: 3P 60Hz PAD MOUNTED TRANSFORMER)
  capacityKva: number | null;
  spec: string; // 규격 · 전압 (예: 34.5kV - 480/277V)
  quantity: number;
  /** 단위당 원가 (원) */
  material: number; // 재료비
  packing: number; // 포장비
  logistics: number; // 물류비
  outsourcing: number; // 외주비
  base: BaseAmount;
};

export type ExcelRowResult = {
  /** USD 기준 금액 (원, 단위당) */
  baseKrw: number;
  /** 단위당 원가 합계 (재료비 + 포장비 + 물류비 + 외주비) */
  unitCost: number;
  /** 재료비 비율 (0~1). 기준 금액이 0이면 계산할 수 없어 null */
  materialRatio: number | null;
  unitDiff: number;
  totalDiff: number;
  /** 기준 금액 합계 (단위당 기준 금액 × 수량) */
  totalBaseKrw: number;
  /** 환율에 따라 바뀌는 행인지 (krw 기준이면 환율과 무관) */
  rateDependent: boolean;
};

export type ExcelQuoteResult = {
  krwPerUsd: number;
  rows: ExcelRowResult[];
  totals: {
    quantity: number;
    totalBaseKrw: number;
    totalCost: number;
    totalDiff: number;
    /** 전체 재료비 ÷ 전체 기준 금액 */
    materialRatio: number | null;
  };
};

export function baseAmountKrw(base: BaseAmount, krwPerUsd: number): number {
  return base.kind === "usd" ? base.usdUnitPrice * krwPerUsd : base.krwAmount;
}

export function calcExcelRow(row: ExcelQuoteRow, krwPerUsd: number): ExcelRowResult {
  const baseKrw = baseAmountKrw(row.base, krwPerUsd);
  const unitCost = row.material + row.packing + row.logistics + row.outsourcing;
  const unitDiff = baseKrw - row.material - row.packing - row.logistics - row.outsourcing;
  return {
    baseKrw,
    unitCost,
    materialRatio: baseKrw !== 0 ? row.material / baseKrw : null,
    unitDiff,
    totalDiff: unitDiff * row.quantity,
    totalBaseKrw: baseKrw * row.quantity,
    rateDependent: row.base.kind === "usd",
  };
}

export function calcExcelQuote(rows: ExcelQuoteRow[], krwPerUsd: number): ExcelQuoteResult {
  const results = rows.map((r) => calcExcelRow(r, krwPerUsd));
  const totalBaseKrw = results.reduce((s, r) => s + r.totalBaseKrw, 0);
  const totalMaterial = rows.reduce((s, r) => s + r.material * r.quantity, 0);
  return {
    krwPerUsd,
    rows: results,
    totals: {
      quantity: rows.reduce((s, r) => s + r.quantity, 0),
      totalBaseKrw,
      totalCost: results.reduce((s, r, i) => s + r.unitCost * rows[i].quantity, 0),
      totalDiff: results.reduce((s, r) => s + r.totalDiff, 0),
      materialRatio: totalBaseKrw !== 0 ? totalMaterial / totalBaseKrw : null,
    },
  };
}

/** 환율별 시뮬레이션 — 같은 원가로 여러 환율의 결과를 한 번에 비교 */
export function simulateRates(rows: ExcelQuoteRow[], rates: readonly number[] = SIMULATION_RATES): ExcelQuoteResult[] {
  return rates.map((rate) => calcExcelQuote(rows, rate));
}

/** 표시용: 원 단위 반올림 (계산에는 쓰지 않는다) */
export const formatWon = (n: number) => Math.round(n).toLocaleString("ko-KR");
/** ₩ 표시 (음수는 -₩1,234) */
export const won = (n: number) => (Math.round(n) < 0 ? `-₩${formatWon(-n)}` : `₩${formatWon(n)}`);
/** 표시용: 엑셀처럼 소수 둘째 자리 (0.54) */
export const formatRatio = (r: number | null) => (r === null ? "-" : r.toFixed(2));
/** 표시용: 백분율 (53.68%) */
export const formatRatioPct = (r: number | null) => (r === null ? "-" : `${(r * 100).toFixed(2)}%`);
