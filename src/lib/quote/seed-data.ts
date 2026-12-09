import { inferStage } from "./incoterms";
import type { CostLine, CostTemplateInput } from "./types";

/** 시드용 원가표 입력 — 줄 id는 DB가 만든다 */
export type SeedTemplate = Omit<CostTemplateInput, "lines"> & { lines: SeedLine[] };

/**
 * ⚠️ 시연용 샘플 원가표 (가상 데이터) — `npm run db:seed`로 DB에 등록된다.
 * 실제 운영 시에는 원가표 관리 화면에서 회사 Excel 원가표를 붙여넣거나 업로드해 교체한다.
 * 금액 단위: KRW
 */

type SeedLine = Omit<CostLine, "id">;

const line = (
  category: CostLine["category"],
  name: string,
  spec: string,
  qty: number,
  unit: string,
  unitCost: number,
  basis: CostLine["basis"] = "unit",
): SeedLine => ({
  category,
  name,
  spec,
  qty,
  unit,
  unitCost,
  basis,
  stage: category === "logistics" ? inferStage(`${name} ${spec}`) : null,
});

const SAMPLE_NOTE = "시연용 샘플 데이터 (가상 금액)";

/** 3상 Pad-mounted 변압기 */
function padMounted(kva: number, winding: "copper" | "aluminum", loopRadial: "loop" | "radial") {
  const s = kva / 300; // 300kVA 기준 물량 배율
  const cu = winding === "copper";
  return {
    name: `Pad-mounted ${kva}kVA (${cu ? "Cu" : "Al"}, ${loopRadial === "loop" ? "Loop" : "Radial"})`,
    productType: "pad-mounted",
    capacityKva: kva,
    phase: 3,
    primaryVoltage: "34.5 kV",
    secondaryVoltage: "480Y/277 V",
    windingMaterial: winding,
    cooling: "ONAN",
    loopRadial,
    currency: "KRW",
    note: SAMPLE_NOTE,
    lines: [
      line("material", "철심 (규소강판)", "CRGO 0.27mm", Math.round(780 * s), "kg", 4800),
      line("material", cu ? "권선 동선" : "권선 알루미늄선", cu ? "Cu 평각선" : "Al 평각선", Math.round((cu ? 420 : 260) * s), "kg", cu ? 15500 : 6200),
      line("material", "절연재", "Kraft / Pressboard", 1, "lot", Math.round(950000 * s)),
      line("material", "탱크 · 캐비닛", "Mild steel, 도장 포함", 1, "set", Math.round(3200000 * Math.sqrt(s))),
      line("material", "절연유", "Mineral oil", Math.round(620 * s), "L", 2300),
      line("material", "1차 부싱 · 엘보", "35kV class 200A", loopRadial === "loop" ? 6 : 3, "ea", 185000),
      line("material", "2차 부싱", "LV spade", 4, "ea", 95000),
      line("material", "부속품", "LBOR 스위치, Bay-O-Net 퓨즈, 게이지류", 1, "set", 1650000),
      line("winding", "1차(고압) 권선 외주 가공", "외주", 1, "set", Math.round(1400000 * s)),
      line("winding", "2차(저압) 권선 외주 가공", "외주", 1, "set", Math.round(800000 * s)),
      line("packing", "수출 목재 포장", "스키드 + 방습 포장", 1, "set", Math.round(420000 * Math.sqrt(s))),
      line("logistics", "국내 운송 (공장→부산항)", "트럭", 1, "건", 1300000, "order"),
      line("logistics", "부산항 부대비용", "THC · 통관 · 서류", 1, "건", 900000, "order"),
      line("other", "조립 · 진공 주유", "", 1, "set", Math.round(1200000 * s)),
      line("other", "출하 시험 (검사비)", "Routine test", 1, "set", 650000),
    ],
  } satisfies SeedTemplate;
}

/** 단상 Pole-mounted 변압기 */
function poleMounted(kva: number) {
  const s = kva / 50; // 50kVA 기준
  return {
    name: `Pole-mounted ${kva}kVA (Cu)`,
    productType: "pole-mounted",
    capacityKva: kva,
    phase: 1,
    primaryVoltage: "7.2 kV",
    secondaryVoltage: "120/240 V",
    windingMaterial: "copper",
    cooling: "ONAN",
    loopRadial: null,
    currency: "KRW",
    note: SAMPLE_NOTE,
    lines: [
      line("material", "철심 (규소강판)", "CRGO 0.27mm", Math.round(165 * s), "kg", 4800),
      line("material", "권선 동선", "Cu 환선/평각선", Math.round(78 * s), "kg", 15500),
      line("material", "절연재", "Kraft / Pressboard", 1, "lot", Math.round(160000 * s)),
      line("material", "탱크 · 행거 브래킷", "Mild steel, 도장 포함", 1, "set", Math.round(620000 * Math.sqrt(s))),
      line("material", "절연유", "Mineral oil", Math.round(95 * s), "L", 2300),
      line("material", "부싱 · 피뢰기 · 부속품", "", 1, "set", 380000),
      line("winding", "권선 외주 가공", "외주", 1, "set", Math.round(420000 * s)),
      line("packing", "수출 목재 포장", "크레이트", 1, "set", 120000),
      line("logistics", "국내 운송 (공장→부산항)", "트럭", 1, "건", 900000, "order"),
      line("logistics", "부산항 부대비용", "THC · 통관 · 서류", 1, "건", 700000, "order"),
      line("other", "조립 · 주유", "", 1, "set", Math.round(260000 * s)),
      line("other", "출하 시험 (검사비)", "Routine test", 1, "set", 180000),
    ],
  } satisfies SeedTemplate;
}

export const SEED_TEMPLATES = [
  padMounted(167, "copper", "loop"),
  padMounted(300, "copper", "loop"),
  padMounted(300, "aluminum", "loop"),
  padMounted(300, "copper", "radial"),
  padMounted(500, "copper", "loop"),
  padMounted(750, "copper", "loop"),
  padMounted(1000, "copper", "loop"),
  padMounted(2500, "copper", "loop"),
  padMounted(3000, "copper", "loop"),
  poleMounted(25),
  poleMounted(50),
  poleMounted(75),
  poleMounted(100),
];
