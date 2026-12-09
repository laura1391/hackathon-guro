import type { CostLine, CostTable } from "./types";

/**
 * ⚠️ 시연용 샘플 원가표 (가상 데이터).
 * 실제 운영 시에는 회사의 Excel 원가표를 DB로 옮기거나 업로드 기능으로 대체한다.
 * 금액 단위: KRW
 */

let seq = 0;
const line = (
  category: CostLine["category"],
  name: string,
  spec: string,
  qty: number,
  unit: string,
  unitCost: number,
  basis: CostLine["basis"] = "unit",
): CostLine => ({ id: `base-${++seq}`, category, name, spec, qty, unit, unitCost, basis });

/** 3상 Pad-mounted 변압기 원가표를 용량·권선 재질에 따라 생성 */
function padMounted(
  kva: number,
  winding: "copper" | "aluminum",
  loopRadial: "loop" | "radial",
): CostTable {
  const s = kva / 300; // 300kVA 기준 물량 배율
  const cu = winding === "copper";
  const conductorKg = Math.round((cu ? 420 : 260) * s);
  return {
    id: `PMT-${kva}-${cu ? "CU" : "AL"}-${loopRadial === "loop" ? "L" : "R"}`,
    name: `3상 Pad-mounted 변압기 ${kva}kVA (${cu ? "동" : "알루미늄"} 권선, ${loopRadial === "loop" ? "Loop" : "Radial"})`,
    productType: "pad-mounted",
    capacityKva: kva,
    phase: 3,
    primaryVoltage: "34.5 kV",
    secondaryVoltage: "480Y/277 V",
    windingMaterial: winding,
    cooling: "ONAN",
    loopRadial,
    updatedAt: "2026-11-01",
    lines: [
      line("material", "규소강판 (코어)", "CRGO 0.27mm", Math.round(780 * s), "kg", 4800),
      line("material", cu ? "권선 동선" : "권선 알루미늄선", cu ? "Cu 평각선" : "Al 평각선", conductorKg, "kg", cu ? 15500 : 6200),
      line("material", "절연지 · 절연물", "Kraft / Pressboard", 1, "lot", Math.round(950000 * s)),
      line("material", "외함 (탱크) · 캐비닛", "Mild steel, 도장 포함", 1, "set", Math.round(3200000 * Math.sqrt(s))),
      line("material", "절연유", "Mineral oil", Math.round(620 * s), "L", 2300),
      line("material", "1차 부싱 · 엘보", "35kV class 200A", loopRadial === "loop" ? 6 : 3, "ea", 185000),
      line("material", "2차 부싱", "LV spade", 4, "ea", 95000),
      line("material", "부속품", "LBOR 스위치, Bay-O-Net 퓨즈, 게이지류", 1, "set", 1650000),
      line("winding", "1차(고압) 권선 가공", "외주", 1, "set", Math.round(1400000 * s)),
      line("winding", "2차(저압) 권선 가공", "외주", 1, "set", Math.round(800000 * s)),
      line("labor", "조립", "코어·권선 조립, 진공 주유", 1, "set", Math.round(1200000 * s)),
      line("labor", "출하 시험", "Routine test", 1, "set", 650000),
      line("packing", "수출 포장", "목재 스키드 + 방습 포장", 1, "set", 420000),
      line("logistics", "내륙 운송 (공장→부산항)", "트럭", 1, "order", 1300000, "order"),
      line("logistics", "부산항 부대비용", "THC · 통관 · 서류", 1, "order", 900000, "order"),
    ],
  };
}

/** 단상 Control Transformer (건식) 원가표 */
function controlTransformer(kva: number): CostTable {
  const s = kva; // 1kVA 기준
  return {
    id: `CT-${kva}-1P`,
    name: `단상 Control Transformer ${kva}kVA (건식, 동 권선)`,
    productType: "control",
    capacityKva: kva,
    phase: 1,
    primaryVoltage: "400 V",
    secondaryVoltage: "230 V / 24 V",
    windingMaterial: "copper",
    cooling: "AN (Dry)",
    loopRadial: null,
    updatedAt: "2026-11-01",
    lines: [
      line("material", "규소강판 (EI 코어)", "50PN470", Math.round(7.5 * s ** 0.85 * 10) / 10, "kg", 3900),
      line("material", "권선 동선", "Enamelled Cu", Math.round(3.2 * s ** 0.85 * 10) / 10, "kg", 16500),
      line("material", "보빈 · 절연물", "Class F", 1, "set", Math.round(9000 * s ** 0.6)),
      line("material", "단자대 · 브래킷", "", 1, "set", 7500),
      line("material", "바니쉬 함침", "", 1, "set", Math.round(3000 * s ** 0.6)),
      line("winding", "권선 가공", "외주", 1, "set", Math.round(14000 * s ** 0.7)),
      line("labor", "조립 · 시험", "", 1, "set", 12000),
      line("packing", "개별 박스 포장", "Carton", 1, "set", 3500),
      line("logistics", "내륙 운송 (공장→부산항)", "LCL", 1, "order", 450000, "order"),
      line("logistics", "부산항 부대비용", "THC · 통관 · 서류", 1, "order", 380000, "order"),
    ],
  };
}

export const COST_TABLES: CostTable[] = [
  padMounted(300, "copper", "loop"),
  padMounted(300, "aluminum", "loop"),
  padMounted(300, "copper", "radial"),
  padMounted(500, "copper", "loop"),
  padMounted(500, "aluminum", "radial"),
  padMounted(750, "copper", "loop"),
  padMounted(1000, "copper", "loop"),
  controlTransformer(1),
  controlTransformer(3),
  controlTransformer(5),
];

export function getCostTable(id: string): CostTable | undefined {
  return COST_TABLES.find((t) => t.id === id);
}
