import type { ProductSpec } from "@/lib/rfq/schema";
import type { CostTemplate } from "./types";

export type TableMatch = {
  table: CostTemplate;
  score: number;
  /** 일치/불일치 근거 (화면 표시용) */
  reasons: { ok: boolean; text: string }[];
};

/** "300 kVA", "1,000kVA", "1.5 MVA", "500VA" → kVA 숫자 */
export function parseKva(text: string | null): number | null {
  if (!text) return null;
  const m = text.replace(/,/g, "").match(/(\d+(?:\.\d+)?)\s*(m|k)?\s*va\b/i);
  if (!m) return null;
  const n = Number(m[1]);
  const unit = (m[2] ?? "").toLowerCase();
  return unit === "m" ? n * 1000 : unit === "k" ? n : n / 1000;
}

/** "10 Units", "2,000 pcs" → 숫자 */
export function parseQuantity(text: string | null): number | null {
  if (!text) return null;
  const m = text.replace(/,/g, "").match(/\d+/);
  return m ? Number(m[0]) : null;
}

export function productTypeOf(text: string | null): CostTemplate["productType"] | null {
  if (!text) return null;
  const t = text.toLowerCase();
  if (t.includes("pad")) return "pad-mounted";
  if (t.includes("pole")) return "pole-mounted";
  if (t.includes("control")) return "control";
  return null;
}

export function phaseOf(text: string | null): 1 | 3 | null {
  if (!text) return null;
  if (/\bthree\b|\b3\s*-?\s*(phase|ph\b|φ)|3상/i.test(text)) return 3;
  if (/\bsingle\b|\b1\s*-?\s*(phase|ph\b|φ)|단상/i.test(text)) return 1;
  return null;
}

export function windingOf(text: string | null): CostTemplate["windingMaterial"] | null {
  if (!text) return null;
  const cu = /copper|\bcu\b|동/i.test(text);
  const al = /alumin|\bal\b|알루미늄/i.test(text);
  if (cu && !al) return "copper";
  if (al && !cu) return "aluminum";
  return null;
}

export function loopRadialOf(text: string | null): CostTemplate["loopRadial"] {
  if (!text) return null;
  if (/loop/i.test(text)) return "loop";
  if (/radial/i.test(text)) return "radial";
  return null;
}

const WINDING_LABEL = { copper: "동", aluminum: "알루미늄" } as const;

/** 추출된 사양과 저장된 기준 원가표를 비교해 유사한 순으로 정렬 (spec 4-3) */
export function rankCostTables(product: ProductSpec, templates: CostTemplate[]): TableMatch[] {
  const type = productTypeOf(product.product_type.value ?? product.product_name);
  const kva = parseKva(product.capacity.value);
  const phase = phaseOf(product.phase.value);
  const winding = windingOf(product.winding_material.value);
  const loopRadial = loopRadialOf(product.loop_radial.value);

  return templates.map((table) => {
    let score = 0;
    const reasons: TableMatch["reasons"] = [];

    if (type) {
      const ok = table.productType === type;
      score += ok ? 40 : -40;
      reasons.push({ ok, text: ok ? "제품 종류 일치" : "제품 종류 다름" });
    }
    if (kva !== null) {
      const ratio = Math.max(kva, table.capacityKva) / Math.min(kva, table.capacityKva);
      const ok = ratio === 1;
      score += ok ? 30 : Math.max(0, 20 - (ratio - 1) * 20);
      reasons.push({ ok, text: ok ? `용량 일치 (${table.capacityKva}kVA)` : `용량 다름 (원가표 ${table.capacityKva}kVA)` });
    }
    if (phase !== null) {
      const ok = table.phase === phase;
      score += ok ? 10 : -10;
      reasons.push({ ok, text: ok ? "상 일치" : "상 다름" });
    }
    if (winding) {
      const ok = table.windingMaterial === winding;
      score += ok ? 10 : 0;
      reasons.push({ ok, text: ok ? `권선 재질 일치 (${WINDING_LABEL[winding]})` : `권선 재질 다름 (원가표 ${WINDING_LABEL[table.windingMaterial]})` });
    }
    if (loopRadial && table.loopRadial) {
      const ok = table.loopRadial === loopRadial;
      score += ok ? 5 : 0;
      reasons.push({ ok, text: ok ? "Loop/Radial 일치" : "Loop/Radial 다름" });
    }
    return { table, score, reasons };
  }).sort((a, b) => b.score - a.score);
}
