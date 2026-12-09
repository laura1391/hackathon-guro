import { LOGISTICS_STAGES, type CostLine, type LogisticsStage } from "./types";

/**
 * 인코텀즈별로 판매자가 부담해 견적 가격에 포함하는 물류 구간 (spec 5-3).
 * 보험은 CIF/CIP만 판매자 의무. DDP는 수입 관세·부가세도 판매자 부담이지만 별도 확인이 필요하다.
 */
const SCOPES: Record<string, LogisticsStage[]> = {
  EXW: [],
  FCA: ["inland", "export"],
  FAS: ["inland", "export"],
  FOB: ["inland", "export"],
  CFR: ["inland", "export", "freight"],
  CPT: ["inland", "export", "freight"],
  CIF: ["inland", "export", "freight", "insurance"],
  CIP: ["inland", "export", "freight", "insurance"],
  DAP: ["inland", "export", "freight", "destination"],
  DPU: ["inland", "export", "freight", "destination"],
  DDP: ["inland", "export", "freight", "destination"],
};

export const INCOTERM_CODES = Object.keys(SCOPES);

/** "FOB Busan" → "FOB" */
export function parseIncoterm(text: string | null | undefined): string | null {
  if (!text) return null;
  const m = text.toUpperCase().match(new RegExp(`\\b(${INCOTERM_CODES.join("|")})\\b`));
  return m ? m[1] : null;
}

/** 포함되는 물류 구간. 인코텀즈를 알 수 없으면 null (= 모든 물류비 포함) */
export function incotermStages(incoterms: string | null | undefined): LogisticsStage[] | null {
  const code = parseIncoterm(incoterms);
  return code ? SCOPES[code] : null;
}

export const stageLabel = (stage: LogisticsStage) => LOGISTICS_STAGES.find((s) => s.key === stage)!.label;

/** 항목명·사양으로 물류 구간 추정 (구간이 지정되지 않은 기존 데이터용) */
export function inferStage(text: string): LogisticsStage | null {
  const t = text.toLowerCase();
  if (/보험|insurance/.test(t)) return "insurance";
  if (/해상|항공|운임|\bfreight\b|\bocean\b|\bsea\b|\bair\b/.test(t)) return "freight";
  if (/도착|현지|양하|수입|destination|import|delivery to/.test(t)) return "destination";
  if (/국내|내륙|트럭|공장|inland|trucking/.test(t)) return "inland";
  if (/thc|통관|서류|부대|선적항|부산항|항만|export|customs|port/.test(t)) return "export";
  return null;
}

/** 물류비 항목의 구간 (지정값 우선, 없으면 추정). 물류비가 아니면 null */
export function lineStage(line: CostLine): LogisticsStage | null {
  if (line.category !== "logistics") return null;
  return line.stage ?? inferStage(`${line.name} ${line.spec}`);
}

/** 이 인코텀즈의 견적 가격에 포함되는 항목인지 */
export function isLineIncluded(line: CostLine, incoterms: string | null | undefined): boolean {
  const stages = incotermStages(incoterms);
  const stage = lineStage(line);
  if (!stages || !stage) return true; // 인코텀즈를 모르거나 구간을 모르면 빠뜨리지 않도록 포함
  return stages.includes(stage);
}

/** 화면 안내 문구 */
export function describeScope(incoterms: string | null | undefined): string {
  const code = parseIncoterm(incoterms);
  if (!code) return "인코텀즈가 정해지지 않아 입력된 물류비를 모두 원가에 포함합니다.";
  const stages = SCOPES[code];
  if (stages.length === 0) return `${code}: 공장 인도 조건 — 물류비는 견적 가격에 포함하지 않습니다.`;
  const excluded = LOGISTICS_STAGES.filter((s) => !stages.includes(s.key)).map((s) => s.label);
  return (
    `${code} — 견적 가격에 포함: ${stages.map(stageLabel).join(", ")}` +
    (excluded.length ? ` · 바이어 부담: ${excluded.join(", ")}` : "") +
    (code === "DDP" ? " · 수입 관세·부가세도 판매자 부담이니 별도 확인하세요." : "")
  );
}
