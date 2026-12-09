import { z } from "zod";

/**
 * 바이어 문의(RFQ) 분석 결과 스키마.
 * Claude 구조화 출력(structured outputs)의 형식이자, 화면에서 쓰는 타입의 기준.
 * 값이 문의에 없으면 추측하지 않고 null로 둔다.
 */
export const ProductSpecSchema = z.object({
  product_name: z
    .string()
    .nullable()
    .describe("제품명/모델명 (예: Toroidal Transformer, Model TX-500)"),
  product_type: z
    .string()
    .nullable()
    .describe("제품 종류 (예: transformer, reactor, coil)"),
  capacity: z.string().nullable().describe("용량, 단위 포함 (예: 500VA, 3kVA)"),
  voltage: z
    .string()
    .nullable()
    .describe("전압. 입력/출력이 있으면 함께 표기 (예: IN 220V / OUT 24V)"),
  frequency: z.string().nullable().describe("주파수 (예: 50/60Hz)"),
  phase: z.string().nullable().describe("상 (예: single-phase, 3-phase)"),
  quantity: z.string().nullable().describe("수량, 단위 포함 (예: 1,000 pcs)"),
  other_specs: z
    .array(z.string())
    .describe("그 밖의 사양: 인증(UL, CE), 절연등급, 치수, 단자 형태 등"),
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
  commercial: z.object({
    delivery: z.string().nullable().describe("희망 납기 또는 리드타임"),
    incoterms: z.string().nullable().describe("인코텀즈 (예: FOB Busan, CIF Hamburg)"),
    destination: z.string().nullable().describe("도착지 국가/항구"),
    payment_terms: z.string().nullable(),
    currency: z.string().nullable(),
    target_price: z.string().nullable(),
  }),
  missing_info: z
    .array(
      z.object({
        field: z.string().describe("누락 항목 키 (예: products[0].voltage, commercial.incoterms)"),
        label_ko: z.string().describe("누락 항목 이름 (한국어)"),
        reason_ko: z.string().describe("견적에 왜 필요한지 (한국어, 한 문장)"),
        question_en: z.string().describe("바이어에게 보낼 영문 질문 한 문장"),
      }),
    )
    .describe("견적 산출에 필요하지만 문의에 없거나 모호한 정보"),
  ready_for_quote: z.boolean().describe("필수 정보가 모두 있어 바로 견적 가능한지"),
  reply_email: z.object({
    subject: z.string(),
    body: z.string().describe("영문 이메일 본문 (인사말~서명까지, 줄바꿈 포함)"),
  }),
});

export type ProductSpec = z.infer<typeof ProductSpecSchema>;
export type RfqAnalysis = z.infer<typeof RfqAnalysisSchema>;

/** 견적 산출 필수 항목 — 화면의 체크리스트와 프롬프트가 같은 기준을 쓴다. */
export const REQUIRED_PRODUCT_FIELDS = [
  { key: "product_name", label: "제품명" },
  { key: "capacity", label: "용량" },
  { key: "voltage", label: "전압" },
  { key: "quantity", label: "수량" },
] as const satisfies ReadonlyArray<{ key: keyof ProductSpec; label: string }>;

export const REQUIRED_COMMERCIAL_FIELDS = [
  { key: "delivery", label: "납기" },
  { key: "incoterms", label: "인코텀즈" },
] as const satisfies ReadonlyArray<{ key: keyof RfqAnalysis["commercial"]; label: string }>;
