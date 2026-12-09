/** 원가 항목 (spec 4-2, 5-1) */
export const COST_CATEGORIES = [
  { key: "material", label: "BOM 자재비", hint: "철심, 권선, 절연재, 오일, 탱크 등" },
  { key: "winding", label: "권선 외주비", hint: "권선 외주업체 작업 비용" },
  { key: "packing", label: "포장비", hint: "목재 포장, 수출 포장 등" },
  { key: "logistics", label: "물류비", hint: "국내 운송 및 국제 운송 비용" },
  { key: "other", label: "기타 비용", hint: "검사비, 부대 비용 등" },
] as const;

export type CostCategory = (typeof COST_CATEGORIES)[number]["key"];
export const COST_CATEGORY_KEYS = COST_CATEGORIES.map((c) => c.key) as [CostCategory, ...CostCategory[]];

export const CURRENCIES = ["KRW", "USD"] as const;
export type Currency = (typeof CURRENCIES)[number];

export const PRODUCT_TYPES = [
  { key: "pad-mounted", label: "Pad-mounted Transformer" },
  { key: "pole-mounted", label: "Pole-mounted Transformer" },
  { key: "control", label: "Control Transformer" },
  { key: "other", label: "기타" },
] as const;
export type ProductType = (typeof PRODUCT_TYPES)[number]["key"];

/**
 * 물류비 구간 — 인코텀즈에 따라 견적 가격에 포함되는 범위가 달라진다 (spec 5-3).
 */
export const LOGISTICS_STAGES = [
  { key: "inland", label: "국내 운송", hint: "공장 → 선적항" },
  { key: "export", label: "수출 통관 · 선적항 비용", hint: "THC, 통관, 서류" },
  { key: "freight", label: "해상 · 항공 운임", hint: "선적항 → 도착항" },
  { key: "insurance", label: "적하보험", hint: "CIF/CIP" },
  { key: "destination", label: "도착지 비용", hint: "양하, 현지 운송, 수입 통관" },
] as const;
export type LogisticsStage = (typeof LOGISTICS_STAGES)[number]["key"];
export const LOGISTICS_STAGE_KEYS = LOGISTICS_STAGES.map((s) => s.key) as [LogisticsStage, ...LogisticsStage[]];

/**
 * 원가 항목 한 줄. 금액은 원가표/시트의 통화 기준.
 * basis = "unit" : 제품 1대당 금액 (qty × unitCost 가 1대 원가)
 * basis = "order": 선적 건당 금액 (주문 수량으로 나눠 1대 원가에 반영)
 */
export type CostLine = {
  id: string;
  category: CostCategory;
  name: string;
  spec: string;
  qty: number;
  unit: string;
  unitCost: number;
  basis: "unit" | "order";
  /** 물류비 구간 (물류비 항목만). 비어 있으면 항목명으로 추정한다 */
  stage?: LogisticsStage | null;
};

/** 제품·사양별 기준 원가표 (DB의 CostTemplate을 화면용으로 직렬화한 것) */
export type CostTemplate = {
  id: string;
  name: string;
  productType: ProductType;
  capacityKva: number;
  phase: number;
  primaryVoltage: string;
  secondaryVoltage: string;
  windingMaterial: "copper" | "aluminum";
  cooling: string;
  loopRadial: "loop" | "radial" | null;
  currency: Currency;
  note: string;
  copiedFromId: string | null;
  createdAt: string;
  updatedAt: string;
  lines: CostLine[];
};

/** 원가표 생성·수정 입력 */
export type CostTemplateInput = Omit<CostTemplate, "id" | "createdAt" | "updatedAt" | "copiedFromId">;

/** 저장된 원가표에서 편집 가능한 필드만 꺼낸다 */
export function templateToInput(t: CostTemplate): CostTemplateInput {
  return {
    name: t.name,
    productType: t.productType,
    capacityKva: t.capacityKva,
    phase: t.phase,
    primaryVoltage: t.primaryVoltage,
    secondaryVoltage: t.secondaryVoltage,
    windingMaterial: t.windingMaterial,
    cooling: t.cooling,
    loopRadial: t.loopRadial,
    currency: t.currency,
    note: t.note,
    lines: t.lines,
  };
}

import type { BaseAmount } from "./excel-calc";

/** margin · markup: 원가에서 단가 산출 / excel: 회사 엑셀 방식 (USD 기준 금액 − 원가 = 차액) */
export type PricingMethod = "margin" | "markup" | "excel";

export const PRICING_METHODS = [
  { key: "margin", label: "매출총이익률 (Gross Margin)", formula: "판매 단가 = 단위당 원가 ÷ (1 − 목표 마진율)" },
  { key: "markup", label: "원가 가산율 (Markup)", formula: "판매 단가 = 단위당 원가 × (1 + 가산율)" },
  { key: "excel", label: "회사 엑셀 방식 (차액)", formula: "차액 = USD 기준 금액 − 재료비 − 포장비 − 물류비 − 외주비" },
] as const;

/** 견적 화면에서 제품 한 개에 대해 편집 중인 원가 시트 (기준 원가표와 별개 사본) */
export type CostSheet = {
  /** 불러온 기준 원가표 id (없으면 직접 입력) */
  templateId: string | null;
  /** 불러올 당시 기준 원가표의 수정일 — 이후 기준이 바뀌었는지 확인용 */
  templateUpdatedAt: string | null;
  currency: Currency;
  quantity: number;
  lines: CostLine[];
  pricingMethod: PricingMethod;
  /** 목표 마진율(margin) 또는 가산율(markup), % */
  pricingPct: number;
  /** 사용자가 최종 단가(견적 통화)를 직접 정했을 때. null이면 계산값 사용 */
  unitPriceOverride: number | null;
  /** 회사 엑셀 방식의 USD 기준 금액 (USD 단가 × 환율 또는 원화 직접 입력). 엑셀 방식일 때만 사용 */
  excelBase?: BaseAmount | null;
};

/** 원가표 변경 이력 한 건 */
export type TemplateChange = {
  kind: "meta" | "added" | "removed" | "changed";
  name: string;
  field?: string;
  before?: string | number | null;
  after?: string | number | null;
};

export type TemplateRevision = {
  id: string;
  createdAt: string;
  source: "create" | "edit" | "copy" | "quote" | "import";
  note: string;
  changes: TemplateChange[];
};
