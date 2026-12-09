import { z } from "zod";

/**
 * 바이어 문의(RFQ) 분석 결과 스키마.
 * Claude 구조화 출력의 형식이자, 화면에서 사용자가 수정하는 데이터의 기준.
 *
 * 각 항목은 값과 상태를 함께 가진다.
 * - provided: 문의에 명확히 있음
 * - missing : 문의에 없음 (값은 null → 화면에 '정보 없음')
 * - unclear : 모호하거나 서로 충돌 (note에 이유)
 */
export const FIELD_STATUSES = ["provided", "missing", "unclear"] as const;
export type FieldStatus = (typeof FIELD_STATUSES)[number];

export const SpecFieldSchema = z.object({
  value: z.string().nullable().describe("원문 그대로의 값(단위 포함). 문의에 없으면 null"),
  status: z.enum(FIELD_STATUSES),
  note: z
    .string()
    .nullable()
    .describe("unclear일 때 무엇이 모호/충돌하는지 한국어로 한 문장. 그 외에는 null"),
});
export type SpecField = z.infer<typeof SpecFieldSchema>;

export const PRODUCT_FIELDS = [
  { key: "product_type", label: "제품 종류", hint: "예: Pad-mounted Transformer", required: true },
  { key: "capacity", label: "용량", hint: "예: 300 kVA", required: true },
  { key: "quantity", label: "수량", hint: "예: 10 Units", required: true },
  { key: "primary_voltage", label: "1차 전압", hint: "예: 34.5 kV", required: true },
  { key: "secondary_voltage", label: "2차 전압", hint: "예: 480Y/277 V", required: true },
  { key: "frequency", label: "주파수", hint: "예: 60 Hz", required: true },
  { key: "phase", label: "상", hint: "예: 3 Phase", required: true },
  { key: "winding_material", label: "권선 재질", hint: "Copper / Aluminum", required: true },
  { key: "cooling", label: "냉각 방식", hint: "예: ONAN", required: true },
  { key: "loop_radial", label: "Loop / Radial", hint: "Loop feed / Radial feed", required: true },
  { key: "connection", label: "연결 방식", hint: "예: Delta / Wye", required: false },
] as const;

export const COMMERCIAL_FIELDS = [
  { key: "incoterms", label: "인코텀즈", hint: "예: FOB Busan", required: true },
  { key: "payment_terms", label: "결제 조건", hint: "예: T/T", required: true },
  { key: "delivery", label: "납기 조건", hint: "예: 8 weeks after PO", required: true },
] as const;

export type ProductFieldKey = (typeof PRODUCT_FIELDS)[number]["key"];
export type CommercialFieldKey = (typeof COMMERCIAL_FIELDS)[number]["key"];

const productShape = Object.fromEntries(
  PRODUCT_FIELDS.map((f) => [f.key, SpecFieldSchema.describe(`${f.label} (${f.hint})`)]),
) as Record<ProductFieldKey, typeof SpecFieldSchema>;

const commercialShape = Object.fromEntries(
  COMMERCIAL_FIELDS.map((f) => [f.key, SpecFieldSchema.describe(`${f.label} (${f.hint})`)]),
) as Record<CommercialFieldKey, typeof SpecFieldSchema>;

export const ProductSpecSchema = z.object({
  product_name: z
    .string()
    .nullable()
    .describe("바이어가 쓴 제품명/모델명 그대로. 없으면 null"),
  ...productShape,
  other_specs: z
    .array(z.string())
    .describe("그 밖에 언급된 사양: 인증(UL, CE), 효율 기준, 탭, 임피던스 등"),
});

export const RfqAnalysisSchema = z.object({
  summary_ko: z.string().describe("문의 내용 요약 (한국어, 2~4문장)"),
  buyer: z.object({
    company: z.string().nullable(),
    contact_name: z.string().nullable(),
    email: z.string().nullable(),
    country: z.string().nullable(),
  }),
  products: z.array(ProductSpecSchema).describe("문의된 제품 목록 (제품별 1개 항목)"),
  commercial: z.object(commercialShape),
});

export type ProductSpec = z.infer<typeof ProductSpecSchema>;
export type RfqAnalysis = z.infer<typeof RfqAnalysisSchema>;

/** 영문 회신 이메일 */
export const ReplyEmailSchema = z.object({
  subject: z.string(),
  body: z.string().describe("영문 이메일 본문 (인사말~서명까지, 줄바꿈 포함)"),
});
export type ReplyEmail = z.infer<typeof ReplyEmailSchema>;

/** 확인이 필요한 항목(정보 없음 또는 확인 필요) 목록 — 필수 항목만 */
export type OpenItem = {
  scope: string; // "제품 1" | "거래 조건"
  productIndex: number | null; // 거래 조건이면 null
  key: ProductFieldKey | CommercialFieldKey;
  label: string;
  status: Exclude<FieldStatus, "provided">;
  value: string | null;
  note: string | null;
};

export function listOpenItems(spec: RfqAnalysis): OpenItem[] {
  const items: OpenItem[] = [];
  spec.products.forEach((product, i) => {
    const scope = spec.products.length > 1 ? `제품 ${i + 1}` : "제품";
    for (const f of PRODUCT_FIELDS) {
      const field = product[f.key];
      if (f.required && field.status !== "provided") {
        items.push({ scope, productIndex: i, key: f.key, label: f.label, status: field.status, value: field.value, note: field.note });
      }
    }
  });
  for (const f of COMMERCIAL_FIELDS) {
    const field = spec.commercial[f.key];
    if (f.required && field.status !== "provided") {
      items.push({ scope: "거래 조건", productIndex: null, key: f.key, label: f.label, status: field.status, value: field.value, note: field.note });
    }
  }
  return items;
}
