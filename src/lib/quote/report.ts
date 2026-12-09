import type { ProductSpec, QuoteSummary, RfqAnalysis } from "@/lib/rfq/schema";
import { calcQuote, costWarnings, lineOrderTotal, linePerUnit, type QuoteCalc } from "./calc";
import { diffLines } from "./diff";
import type { ExcelQuoteResult, ExcelQuoteRow, ExcelRowResult } from "./excel-calc";
import { excelResultFor, simulateSheets } from "./excel-sheet";
import { describeScope, isLineIncluded, lineStage, stageLabel } from "./incoterms";
import {
  COST_CATEGORIES,
  PRICING_METHODS,
  type CostSheet,
  type CostTemplate,
  type Currency,
  type PricingMethod,
} from "./types";

/** 고객 발송용 견적서 정보 */
export type QuoteMeta = {
  quoteNo: string;
  date: string;
  validUntil: string;
  sellerName: string;
  sellerAddress: string;
  sellerContact: string;
  buyerCompany: string;
  buyerContact: string;
  buyerCountry: string;
  incoterms: string;
  paymentTerms: string;
  delivery: string;
  notes: string;
};

/** 고객 발송용 견적 품목 */
export type QuoteItem = {
  description: string;
  specLines: string[];
  quantity: number;
  unit: string;
  unitPrice: number;
};

const SPEC_LINES = [
  ["Capacity", "capacity"],
  ["Primary Voltage", "primary_voltage"],
  ["Secondary Voltage", "secondary_voltage"],
  ["Frequency", "frequency"],
  ["Phase", "phase"],
  ["Winding", "winding_material"],
  ["Cooling", "cooling"],
  ["Feed", "loop_radial"],
  ["Connection", "connection"],
] as const;

export type QuoteContext = {
  spec: RfqAnalysis;
  sheets: CostSheet[];
  krwPerUsd: number;
  quoteCurrency: Currency;
};

export function calcAll({ spec, sheets, krwPerUsd, quoteCurrency }: QuoteContext): QuoteCalc[] {
  const incoterms = spec.commercial.incoterms.value;
  return sheets.map((s) => calcQuote(s, { krwPerUsd, quoteCurrency, incoterms }));
}

const productTitle = (p: ProductSpec, i: number) => p.product_type.value ?? p.product_name ?? `Item ${i + 1}`;

/** 고객 발송용 품목 — 원가·마진 정보는 넣지 않는다 */
export function buildQuoteItems(ctx: QuoteContext): QuoteItem[] {
  const calcs = calcAll(ctx);
  return ctx.spec.products.map((p, i) => {
    const quantity = ctx.sheets[i]?.quantity ?? 1;
    const specLines = SPEC_LINES.flatMap(([label, key]) => (p[key].value ? [`${label}: ${p[key].value}`] : []));
    return {
      description: productTitle(p, i),
      specLines: [...specLines, ...p.other_specs.filter((s) => s.trim())],
      quantity,
      unit: quantity > 1 ? "Units" : "Unit",
      unitPrice: calcs[i]?.unitPrice ?? 0,
    };
  });
}

/**
 * PDF 파일명 자동 생성 (spec 6) — 예: ABC_Corporation_Quotation_20261209.pdf
 * 바이어 회사명의 공백·특수문자는 밑줄로 바꾼다.
 */
export function quoteFileName(meta: Pick<QuoteMeta, "buyerCompany" | "date">, kind: "customer" | "internal"): string {
  const buyer =
    meta.buyerCompany
      .trim()
      .replace(/[^\p{L}\p{N}]+/gu, "_")
      .replace(/^_+|_+$/g, "") || "Buyer";
  const date = (meta.date.match(/\d+/g) ?? []).join("").slice(0, 8);
  return kind === "customer" ? `${buyer}_Quotation_${date}.pdf` : `${buyer}_Internal_Cost_Sheet_${date}.pdf`;
}

/** 이메일(가격·납기 회신, 견적서 첨부 안내)에 넣을 승인된 견적 요약 */
export function buildQuoteSummary(ctx: QuoteContext, meta: QuoteMeta): QuoteSummary {
  const items = buildQuoteItems(ctx);
  return {
    quoteNo: meta.quoteNo,
    date: meta.date,
    validUntil: meta.validUntil,
    currency: ctx.quoteCurrency,
    incoterms: meta.incoterms,
    paymentTerms: meta.paymentTerms,
    delivery: meta.delivery,
    items: items.map((i) => ({ description: i.description, quantity: i.quantity, unit: i.unit, unitPrice: i.unitPrice })),
    total: items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0),
    attachmentName: quoteFileName(meta, "customer"),
  };
}

// ─── 사내 관리용 원가 검토서 ───────────────────────────────────────────────

export type InternalLine = {
  category: string;
  name: string;
  spec: string;
  qty: number;
  unit: string;
  unitCost: number;
  basis: string;
  stage: string | null;
  included: boolean;
  perUnit: number;
  orderTotal: number;
};

export type InternalProduct = {
  title: string;
  specSummary: string;
  quantity: number;
  costCurrency: Currency;
  templateName: string | null;
  templateUpdatedAt: string | null;
  /** 기준 원가표 대비 이 견적에서 바꾼 항목 수 */
  changedFromTemplate: number;
  lines: InternalLine[];
  categories: { label: string; perUnit: number; order: number }[];
  pricingMethod: string;
  pricingKey: PricingMethod;
  pricingPct: number;
  calc: QuoteCalc;
  warnings: string[];
};

export type InternalReport = {
  meta: QuoteMeta;
  quoteCurrency: Currency;
  krwPerUsd: number;
  incoterms: string | null;
  scope: string;
  approvedAt: string | null;
  products: InternalProduct[];
  grandTotal: number;
  grandCostKrw: number;
  grandPriceKrw: number;
  grandMarginKrw: number;
  grandMarginPct: number;
  /** 회사 엑셀 방식 계산표 (엑셀 방식 제품이 있을 때만) */
  excel: InternalExcel | null;
};

export type InternalExcel = {
  krwPerUsd: number;
  rows: (ExcelQuoteRow & ExcelRowResult & { title: string; baseLabel: string })[];
  totals: ExcelQuoteResult["totals"];
  /** 환율별 전체 차액 합계 */
  simulation: { krwPerUsd: number; totalDiff: number }[];
};

function buildInternalExcel(ctx: QuoteContext): InternalExcel | null {
  const idx = ctx.sheets.map((s, i) => (s.pricingMethod === "excel" ? i : -1)).filter((i) => i >= 0);
  if (idx.length === 0) return null;
  const incoterms = ctx.spec.commercial.incoterms.value;
  const sheets = idx.map((i) => ctx.sheets[i]);
  const products = idx.map((i) => ctx.spec.products[i]);
  const { rows, result } = excelResultFor(sheets, products, ctx.krwPerUsd, incoterms);
  return {
    krwPerUsd: ctx.krwPerUsd,
    rows: rows.map((r, k) => ({
      ...r,
      ...result.rows[k],
      title: [productTitle(products[k], idx[k]), products[k]?.capacity.value].filter(Boolean).join(" "),
      baseLabel:
        r.base.kind === "usd"
          ? `$${r.base.usdUnitPrice.toLocaleString("en-US")} × ${ctx.krwPerUsd.toLocaleString("ko-KR")}`
          : "원화 직접 입력",
    })),
    totals: result.totals,
    simulation: simulateSheets(sheets, products, incoterms).map((s) => ({ krwPerUsd: s.krwPerUsd, totalDiff: s.totals.totalDiff })),
  };
}

export function buildInternalReport(
  ctx: QuoteContext & { templates: CostTemplate[]; meta: QuoteMeta; approvedAt: string | null },
): InternalReport {
  const incoterms = ctx.spec.commercial.incoterms.value;
  const calcs = calcAll(ctx);

  const products = ctx.spec.products.map((p, i): InternalProduct => {
    const sheet = ctx.sheets[i];
    const calc = calcs[i];
    const template = ctx.templates.find((t) => t.id === sheet.templateId);
    const q = Math.max(sheet.quantity, 1);
    const lines = COST_CATEGORIES.flatMap((cat) =>
      sheet.lines
        .filter((l) => l.category === cat.key)
        .map((l) => {
          const stage = lineStage(l);
          const included = isLineIncluded(l, incoterms);
          return {
            category: cat.label,
            name: l.name,
            spec: l.spec,
            qty: l.qty,
            unit: l.unit,
            unitCost: l.unitCost,
            basis: l.basis === "order" ? "선적 건당" : "대당",
            stage: stage ? stageLabel(stage) : null,
            included,
            perUnit: included ? linePerUnit(l, q) : 0,
            orderTotal: included ? lineOrderTotal(l, q) : 0,
          };
        }),
    );
    return {
      title: [productTitle(p, i), p.capacity.value].filter(Boolean).join(" "),
      specSummary: [
        p.primary_voltage.value && p.secondary_voltage.value
          ? `${p.primary_voltage.value} / ${p.secondary_voltage.value}`
          : null,
        p.frequency.value,
        p.phase.value,
        p.winding_material.value,
        p.cooling.value,
        p.loop_radial.value,
      ]
        .filter(Boolean)
        .join(" · "),
      quantity: sheet.quantity,
      costCurrency: sheet.currency,
      templateName: template?.name ?? null,
      templateUpdatedAt: template?.updatedAt ?? sheet.templateUpdatedAt,
      changedFromTemplate: template ? diffLines(template.lines, sheet.lines).length : 0,
      lines,
      categories: COST_CATEGORIES.map((c) => ({ label: c.label, perUnit: calc.perUnit[c.key], order: calc.order[c.key] })),
      pricingMethod: PRICING_METHODS.find((m) => m.key === sheet.pricingMethod)!.label,
      pricingKey: sheet.pricingMethod,
      pricingPct: sheet.pricingPct,
      calc,
      warnings: costWarnings(sheet, incoterms).map((w) => w.text),
    };
  });

  const grandTotal = calcs.reduce((s, c) => s + c.total, 0);
  const grandCostKrw = calcs.reduce((s, c) => s + c.totalCostKrw, 0);
  const grandPriceKrw = calcs.reduce((s, c, i) => s + c.unitPriceKrw * Math.max(ctx.sheets[i].quantity, 1), 0);
  return {
    meta: ctx.meta,
    quoteCurrency: ctx.quoteCurrency,
    krwPerUsd: ctx.krwPerUsd,
    incoterms,
    scope: describeScope(incoterms),
    approvedAt: ctx.approvedAt,
    products,
    grandTotal,
    grandCostKrw,
    grandPriceKrw,
    grandMarginKrw: grandPriceKrw - grandCostKrw,
    grandMarginPct: grandPriceKrw > 0 ? ((grandPriceKrw - grandCostKrw) / grandPriceKrw) * 100 : 0,
    excel: buildInternalExcel(ctx),
  };
}
