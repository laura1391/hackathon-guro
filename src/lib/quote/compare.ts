import { calcQuote, type QuoteCalc } from "./calc";
import { diffLines } from "./diff";
import type { QuoteSnapshot } from "./history";
import { COST_CATEGORIES, type CostLine, type CostSheet, type CostTemplate, type TemplateChange } from "./types";

/**
 * 과거 견적과 현재 원가 비교 (spec 7 추가 기능).
 * 과거 견적의 원가 시트에 '지금의 기준 원가표' 값을 다시 적용해, 원가 변동과 그에 따른 마진 변동을 보여준다.
 * 과거 견적 자체(스냅샷)는 바꾸지 않는다.
 */

export type ProductComparison = {
  title: string;
  templateName: string | null;
  /** ok: 비교 가능 · no-template: 원가표 없이 직접 입력한 견적 · deleted: 원가표가 삭제됨 */
  status: "ok" | "no-template" | "deleted";
  /** 견적 당시 기준 원가표 → 현재 기준 원가표 변경 내역 */
  baseChanges: TemplateChange[];
  categories: { label: string; past: number; current: number }[];
  past: QuoteCalc;
  /** 현재 원가 + 과거와 같은 단가로 팔 때 */
  currentAtPastPrice: QuoteCalc;
  /** 현재 원가 + 과거와 같은 마진율(가산율)로 다시 계산할 때 */
  currentAtSamePolicy: QuoteCalc;
};

/**
 * 과거 시트의 줄에 현재 기준 원가표 값을 반영한다.
 * - 원가표에서 온 줄(id 일치)은 견적 이후 원가표에서 바뀐 경우에만 현재 값으로
 *   (원가표가 그대로면 견적 때 직접 고친 값을 유지)
 * - 그 사이 원가표에서 삭제된 줄은 빼고, 새로 추가된 줄은 더한다
 * - 해상운임처럼 견적에서만 입력한 줄은 그대로 둔다
 */
export function applyCurrentBase(sheetLines: CostLine[], pastBase: CostTemplate | undefined, currentBase: CostTemplate): CostLine[] {
  const pastLines = pastBase?.lines ?? [];
  const pastById = new Map(pastLines.map((l) => [l.id, l]));
  const pairs = pairLines(pastLines, currentBase.lines);
  const pairedCurrent = new Set([...pairs.values()].map((l) => l.id));
  const merged: CostLine[] = [];
  for (const line of sheetLines) {
    const then = pastById.get(line.id);
    if (!then) {
      merged.push({ ...line }); // 견적에서만 넣은 줄
      continue;
    }
    const now = pairs.get(then.id);
    if (!now) continue; // 그 사이 원가표에서 삭제된 줄
    merged.push(sameLine(then, now) ? { ...line } : { ...now, id: line.id });
  }
  // 그 사이 원가표에 새로 추가된 줄
  for (const l of currentBase.lines) if (!pairedCurrent.has(l.id)) merged.push({ ...l });
  return merged;
}

/**
 * 과거 원가표 줄 → 현재 원가표 줄 짝짓기 (diffLines와 같은 규칙).
 * 원가표를 수정하면 줄 id가 새로 매겨질 수 있어 id가 없으면 원가 항목+항목명으로 짝짓는다.
 */
function pairLines(before: CostLine[], after: CostLine[]): Map<string, CostLine> {
  const key = (l: CostLine) => `${l.category}::${l.name.trim()}`;
  const unmatched = new Map(before.map((l) => [l.id, l]));
  const byKey = new Map<string, CostLine>();
  for (const l of before) if (!byKey.has(key(l))) byKey.set(key(l), l);
  const pairs = new Map<string, CostLine>();
  for (const a of after) {
    let b = unmatched.get(a.id);
    if (!b) {
      const candidate = byKey.get(key(a));
      if (candidate && unmatched.has(candidate.id)) b = candidate;
    }
    if (!b) continue;
    unmatched.delete(b.id);
    pairs.set(b.id, a);
  }
  return pairs;
}

function sameLine(a: CostLine, b: CostLine): boolean {
  return (
    a.category === b.category &&
    a.name === b.name &&
    a.spec === b.spec &&
    a.qty === b.qty &&
    a.unit === b.unit &&
    a.unitCost === b.unitCost &&
    a.basis === b.basis &&
    (a.stage ?? null) === (b.stage ?? null)
  );
}

export function compareWithCurrent(
  snap: QuoteSnapshot,
  currentTemplates: CostTemplate[],
  krwPerUsdNow: number,
): ProductComparison[] {
  const incoterms = snap.spec.commercial.incoterms.value;
  const optsPast = { krwPerUsd: snap.krwPerUsd, quoteCurrency: snap.quoteCurrency, incoterms };
  const optsNow = { krwPerUsd: krwPerUsdNow, quoteCurrency: snap.quoteCurrency, incoterms };

  return snap.sheets.map((sheet, i) => {
    const p = snap.spec.products[i];
    const title = [p?.product_type.value ?? p?.product_name ?? `Item ${i + 1}`, p?.capacity.value].filter(Boolean).join(" ");
    const pastBase = snap.templatesUsed.find((t) => t.id === sheet.templateId);
    const currentBase = currentTemplates.find((t) => t.id === sheet.templateId);
    const past = calcQuote(sheet, optsPast);

    const status: ProductComparison["status"] = !sheet.templateId ? "no-template" : currentBase ? "ok" : "deleted";
    const currentSheet: CostSheet =
      status === "ok" ? { ...sheet, lines: applyCurrentBase(sheet.lines, pastBase, currentBase!) } : sheet;

    const currentAtSamePolicy = calcQuote({ ...currentSheet, unitPriceOverride: null }, optsNow);
    const currentAtPastPrice = calcQuote({ ...currentSheet, unitPriceOverride: past.unitPrice }, optsNow);
    // 과거에 단가를 직접 입력했다면 '같은 정책'도 같은 단가로 본다
    const samePolicy = sheet.unitPriceOverride ? currentAtPastPrice : currentAtSamePolicy;

    return {
      title,
      templateName: currentBase?.name ?? pastBase?.name ?? null,
      status,
      baseChanges: pastBase && currentBase ? diffLines(pastBase.lines, currentBase.lines) : [],
      categories: COST_CATEGORIES.map((c) => ({ label: c.label, past: past.perUnit[c.key], current: currentAtPastPrice.perUnit[c.key] })),
      past,
      currentAtPastPrice,
      currentAtSamePolicy: samePolicy,
    };
  });
}
