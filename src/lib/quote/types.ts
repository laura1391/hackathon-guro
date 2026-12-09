export const COST_CATEGORIES = [
  { key: "material", label: "자재비 (BOM)" },
  { key: "winding", label: "권선 외주비" },
  { key: "labor", label: "조립 · 시험비" },
  { key: "packing", label: "포장비" },
  { key: "logistics", label: "물류비" },
  { key: "other", label: "기타" },
] as const;

export type CostCategory = (typeof COST_CATEGORIES)[number]["key"];

/**
 * 원가 항목 한 줄. 금액 단위는 KRW.
 * basis = "unit" : 제품 1대당 금액 (qty × unitCost 가 1대 원가)
 * basis = "order": 주문 전체에 한 번 드는 금액 (주문 수량으로 나눠 1대 원가에 반영)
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
};

/** 제품별 기존 원가표 */
export type CostTable = {
  id: string;
  name: string;
  productType: "pad-mounted" | "pole-mounted" | "control";
  capacityKva: number;
  phase: 1 | 3;
  primaryVoltage: string;
  secondaryVoltage: string;
  windingMaterial: "copper" | "aluminum";
  cooling: string;
  loopRadial: "loop" | "radial" | null;
  updatedAt: string;
  lines: CostLine[];
};

/** 견적 화면에서 제품 한 개에 대해 편집 중인 원가 시트 */
export type CostSheet = {
  tableId: string | null;
  quantity: number;
  lines: CostLine[];
  marginPct: number;
  /** 사용자가 최종 단가(USD)를 직접 정했을 때. null이면 마진율로 계산 */
  unitPriceUsdOverride: number | null;
};
