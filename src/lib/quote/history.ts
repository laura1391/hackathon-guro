import { z } from "zod";
import { RfqAnalysisSchema } from "@/lib/rfq/schema";
import { calcAll, type QuoteMeta } from "./report";
import { CostLineSchema, CostTemplateInputSchema } from "./schema";
import { CURRENCIES, type CostSheet, type CostTemplate, type Currency } from "./types";

/**
 * 견적 이력 (spec 7).
 * 저장할 때의 원가 시트·환율·기준 원가표를 스냅샷으로 통째로 보존한다.
 * 나중에 기준 원가표가 바뀌어도 과거 견적의 원가·단가는 다시 계산되지 않는다.
 */

const str = (max: number) => z.string().max(max);

export const QuoteMetaSchema = z.object({
  quoteNo: z.string().trim().min(1, "견적 번호가 없습니다.").max(100),
  date: str(40),
  validUntil: str(40),
  sellerName: str(200),
  sellerAddress: str(400),
  sellerContact: str(400),
  buyerCompany: str(200),
  buyerContact: str(200),
  buyerCountry: str(100),
  incoterms: str(200),
  paymentTerms: str(300),
  delivery: str(300),
  notes: str(3000),
}) satisfies z.ZodType<QuoteMeta>;

export const CostSheetSchema = z.object({
  templateId: z.string().nullable(),
  templateUpdatedAt: z.string().nullable(),
  currency: z.enum(CURRENCIES),
  quantity: z.number().finite().min(1),
  lines: z.array(CostLineSchema).max(500),
  pricingMethod: z.enum(["margin", "markup", "excel"]),
  pricingPct: z.number().finite().min(0).max(1000),
  unitPriceOverride: z.number().finite().min(0).nullable(),
  excelBase: z
    .discriminatedUnion("kind", [
      z.object({ kind: z.literal("usd"), usdUnitPrice: z.number().finite().min(0) }),
      z.object({ kind: z.literal("krw"), krwAmount: z.number().finite().min(0) }),
    ])
    .nullable()
    .optional(),
});

const CostTemplateSchema = CostTemplateInputSchema.extend({
  id: z.string(),
  copiedFromId: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const QuoteSnapshotSchema = z.object({
  version: z.literal(1),
  inquiry: z.string().max(40000),
  spec: RfqAnalysisSchema,
  sheets: z.array(CostSheetSchema).min(1).max(20),
  /** 견적에 쓴 기준 원가표 — 저장 당시 상태 그대로 */
  templatesUsed: z.array(CostTemplateSchema).max(20),
  meta: QuoteMetaSchema,
  krwPerUsd: z.number().finite().positive(),
  quoteCurrency: z.enum(CURRENCIES),
  approvedAt: z.string().nullable(),
});

export type QuoteSnapshot = {
  version: 1;
  inquiry: string;
  spec: z.infer<typeof RfqAnalysisSchema>;
  sheets: CostSheet[];
  templatesUsed: CostTemplate[];
  meta: QuoteMeta;
  krwPerUsd: number;
  quoteCurrency: Currency;
  approvedAt: string | null;
};

/** 목록에 보이는 견적 요약 */
export type QuoteListItem = {
  id: string;
  quoteNo: string;
  buyerCompany: string;
  buyerCountry: string;
  productSummary: string;
  totalQuantity: number;
  currency: Currency;
  incoterms: string;
  krwPerUsd: number;
  total: number;
  totalCostKrw: number;
  marginPct: number;
  approvedAt: string | null;
  copiedFromId: string | null;
  /** 직접 지정한 나라 폴더 (없으면 바이어 국가로 자동 분류) */
  countryId: string | null;
  createdAt: string;
  updatedAt: string;
  /** 고객 발송용 PDF가 함께 저장되었는지 */
  hasPdf: boolean;
};

export type QuoteRecord = QuoteListItem & { snapshot: QuoteSnapshot };

/** 스냅샷에서 목록용 요약값 계산 (서버에서 다시 계산해 저장 — 화면에서 보낸 합계는 믿지 않는다) */
export function summarizeSnapshot(s: QuoteSnapshot) {
  const ctx = { spec: s.spec, sheets: s.sheets, krwPerUsd: s.krwPerUsd, quoteCurrency: s.quoteCurrency };
  const calcs = calcAll(ctx);
  const total = calcs.reduce((sum, c) => sum + c.total, 0);
  const totalCostKrw = calcs.reduce((sum, c) => sum + c.totalCostKrw, 0);
  const priceKrw = calcs.reduce((sum, c, i) => sum + c.unitPriceKrw * Math.max(s.sheets[i]?.quantity ?? 1, 1), 0);
  const productSummary = s.spec.products
    .map((p, i) =>
      [p.product_type.value ?? p.product_name ?? `Item ${i + 1}`, p.capacity.value, `× ${s.sheets[i]?.quantity ?? 1}`]
        .filter(Boolean)
        .join(" "),
    )
    .join(" / ");
  return {
    quoteNo: s.meta.quoteNo.trim(),
    buyerCompany: s.meta.buyerCompany.trim(),
    buyerCountry: s.meta.buyerCountry.trim(),
    productSummary,
    totalQuantity: s.sheets.reduce((n, sh) => n + Math.round(sh.quantity), 0),
    currency: s.quoteCurrency,
    incoterms: s.meta.incoterms.trim() || (s.spec.commercial.incoterms.value ?? ""),
    krwPerUsd: s.krwPerUsd,
    total,
    totalCostKrw,
    marginPct: priceKrw > 0 ? ((priceKrw - totalCostKrw) / priceKrw) * 100 : 0,
    approvedAt: s.approvedAt ? new Date(s.approvedAt) : null,
  };
}
