import { COST_CATEGORIES, LOGISTICS_STAGES, type CostLine, type CostTemplateInput, type TemplateChange } from "./types";

const META_FIELDS: { key: keyof Omit<CostTemplateInput, "lines">; label: string }[] = [
  { key: "name", label: "원가표 이름" },
  { key: "productType", label: "제품 종류" },
  { key: "capacityKva", label: "용량(kVA)" },
  { key: "phase", label: "상" },
  { key: "primaryVoltage", label: "1차 전압" },
  { key: "secondaryVoltage", label: "2차 전압" },
  { key: "windingMaterial", label: "권선 재질" },
  { key: "cooling", label: "냉각 방식" },
  { key: "loopRadial", label: "Loop/Radial" },
  { key: "currency", label: "통화" },
  { key: "note", label: "메모" },
];

const LINE_FIELDS: { key: keyof CostLine; label: string }[] = [
  { key: "category", label: "원가 항목" },
  { key: "name", label: "항목명" },
  { key: "spec", label: "사양" },
  { key: "qty", label: "수량" },
  { key: "unit", label: "단위" },
  { key: "unitCost", label: "단가" },
  { key: "basis", label: "기준" },
  { key: "stage", label: "물류 구간" },
];

/** 이력에 남길 값 — 코드값(구간·기준·원가 항목)은 화면에 보이는 이름으로 */
function display(key: keyof CostLine, value: CostLine[keyof CostLine]): string | number | null {
  if (value === undefined || value === null) return null;
  if (key === "stage") return LOGISTICS_STAGES.find((s) => s.key === value)?.label ?? String(value);
  if (key === "basis") return value === "order" ? "선적 건당" : "대당";
  if (key === "category") return COST_CATEGORIES.find((c) => c.key === value)?.label ?? String(value);
  return value as string | number;
}

/**
 * 원가 항목 변경 내용.
 * 같은 줄은 id로 짝짓고(원가표에서 불러온 줄은 id 유지), id가 없으면 항목명+원가 항목으로 짝짓는다.
 */
export function diffLines(before: CostLine[], after: CostLine[]): TemplateChange[] {
  const changes: TemplateChange[] = [];
  const key = (l: CostLine) => `${l.category}::${l.name.trim()}`;
  const unmatched = new Map(before.map((l) => [l.id, l]));
  const byKey = new Map<string, CostLine>();
  for (const l of before) if (!byKey.has(key(l))) byKey.set(key(l), l);

  for (const a of after) {
    let b = unmatched.get(a.id);
    if (!b) {
      const candidate = byKey.get(key(a));
      if (candidate && unmatched.has(candidate.id)) b = candidate;
    }
    if (!b) {
      changes.push({ kind: "added", name: a.name || "(이름 없음)", after: `${a.qty} ${a.unit} × ${a.unitCost}` });
      continue;
    }
    unmatched.delete(b.id);
    for (const f of LINE_FIELDS) {
      const before = display(f.key, b[f.key]);
      const after = display(f.key, a[f.key]);
      if (before !== after) {
        changes.push({ kind: "changed", name: a.name || b.name, field: f.label, before, after });
      }
    }
  }
  for (const b of unmatched.values()) {
    changes.push({ kind: "removed", name: b.name || "(이름 없음)", before: `${b.qty} ${b.unit} × ${b.unitCost}` });
  }
  return changes;
}

export function diffTemplate(before: CostTemplateInput, after: CostTemplateInput): TemplateChange[] {
  const changes: TemplateChange[] = [];
  for (const f of META_FIELDS) {
    if ((before[f.key] ?? null) !== (after[f.key] ?? null)) {
      changes.push({ kind: "meta", name: f.label, before: before[f.key] ?? null, after: after[f.key] ?? null });
    }
  }
  return [...changes, ...diffLines(before.lines, after.lines)];
}

export function describeChange(c: TemplateChange): string {
  const v = (x: TemplateChange["before"]) => (x === null || x === undefined || x === "" ? "(없음)" : typeof x === "number" ? x.toLocaleString() : x);
  switch (c.kind) {
    case "meta":
      return `${c.name}: ${v(c.before)} → ${v(c.after)}`;
    case "added":
      return `추가: ${c.name} (${c.after})`;
    case "removed":
      return `삭제: ${c.name} (${c.before})`;
    case "changed":
      return `${c.name} · ${c.field}: ${v(c.before)} → ${v(c.after)}`;
  }
}
