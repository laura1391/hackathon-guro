import type { ProductSpec } from "@/lib/rfq/schema";
import { calcCost, calcQuote, convert } from "./calc";
import { calcExcelQuote, SIMULATION_RATES, type BaseAmount, type ExcelQuoteResult, type ExcelQuoteRow } from "./excel-calc";
import { parseKva } from "./match";
import type { CostSheet, Currency } from "./types";

/**
 * 견적 원가 시트 → 회사 엑셀 계산표 한 행.
 * - 원가는 시트의 원가 항목(견적별 사본)에서 1대당 금액으로 가져온다. 선적 건당 비용은 수량으로 나눈 값.
 * - 엑셀 4개 열에 맞춰: 재료비 = BOM 자재비 + 기타 비용, 외주비 = 권선 외주비
 * - 원화 기준. 원가표 통화가 USD면 해당 환율로 원화 환산한다.
 */
export function sheetToExcelRow(
  sheet: CostSheet,
  product: ProductSpec | undefined,
  krwPerUsd: number,
  incoterms: string | null,
): ExcelQuoteRow {
  const { perUnit } = calcCost(sheet, incoterms);
  const krw = (n: number) => convert(n, sheet.currency, "KRW", krwPerUsd);
  return {
    name: product?.product_type.value ?? product?.product_name ?? "제품",
    capacityKva: parseKva(product?.capacity.value ?? null),
    spec: [product?.primary_voltage.value, product?.secondary_voltage.value].filter(Boolean).join(" - "),
    quantity: Math.max(sheet.quantity, 1),
    material: krw(perUnit.material + perUnit.other),
    packing: krw(perUnit.packing),
    logistics: krw(perUnit.logistics),
    outsourcing: krw(perUnit.winding),
    base: sheet.excelBase ?? { kind: "krw", krwAmount: 0 },
  };
}

export function excelResultFor(
  sheets: CostSheet[],
  products: ProductSpec[],
  krwPerUsd: number,
  incoterms: string | null,
): { rows: ExcelQuoteRow[]; result: ExcelQuoteResult } {
  const rows = sheets.map((s, i) => sheetToExcelRow(s, products[i], krwPerUsd, incoterms));
  return { rows, result: calcExcelQuote(rows, krwPerUsd) };
}

/** 환율별 시뮬레이션 — 원가표가 USD인 경우 원가 환산도 각 환율로 다시 한다 */
export function simulateSheets(
  sheets: CostSheet[],
  products: ProductSpec[],
  incoterms: string | null,
  rates: readonly number[] = SIMULATION_RATES,
): ExcelQuoteResult[] {
  return rates.map((rate) => excelResultFor(sheets, products, rate, incoterms).result);
}

/**
 * 엑셀 방식으로 바꿀 때 처음 채울 기준 금액: 지금 화면의 견적 단가 그대로 (임의 추정 없음).
 * 견적 통화가 USD면 USD 단가, KRW면 원화 금액으로.
 */
export function initialExcelBase(sheet: CostSheet, krwPerUsd: number, quoteCurrency: Currency, incoterms: string | null): BaseAmount {
  const c = calcQuote(sheet, { krwPerUsd, quoteCurrency, incoterms });
  return quoteCurrency === "USD" ? { kind: "usd", usdUnitPrice: c.unitPrice } : { kind: "krw", krwAmount: c.unitPriceKrw };
}
