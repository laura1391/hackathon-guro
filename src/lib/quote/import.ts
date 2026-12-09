import type { CostCategory, CostLine } from "./types";

/**
 * Excel 붙여넣기 / CSV · XLSX 업로드 데이터를 원가 항목으로 바꾸는 로직 (spec 4-4).
 * 자동 인식 결과는 미리보기로만 보여주고, 사용자가 확인해야 반영된다.
 */

export type Cell = string | number | boolean | Date | null;
export type Grid = Cell[][];

export const COLUMN_ROLES = [
  { key: "category", label: "원가 항목(구분)", keywords: ["구분", "분류", "원가항목", "원가 항목", "category", "type", "group"] },
  { key: "name", label: "항목명", keywords: ["항목", "품명", "품목", "자재명", "자재", "내역", "item", "description", "name", "material"] },
  { key: "spec", label: "사양", keywords: ["사양", "규격", "spec", "specification", "비고"] },
  { key: "qty", label: "수량", keywords: ["수량", "소요량", "qty", "quantity", "q'ty"] },
  { key: "unit", label: "단위", keywords: ["단위", "unit", "uom"] },
  { key: "unitCost", label: "단가", keywords: ["단가", "unit price", "unit cost", "price", "원가", "cost"] },
  { key: "amount", label: "금액", keywords: ["금액", "합계", "amount", "total"] },
  { key: "basis", label: "기준(대당/건당)", keywords: ["기준", "basis", "per"] },
] as const;

export type ColumnRole = (typeof COLUMN_ROLES)[number]["key"];
/** 역할 → 열 번호 (없으면 null) */
export type ColumnMapping = Record<ColumnRole, number | null>;

const emptyMapping = (): ColumnMapping =>
  Object.fromEntries(COLUMN_ROLES.map((r) => [r.key, null])) as ColumnMapping;

/** 붙여넣은 텍스트 또는 CSV 파일 → 표. Excel 복사는 탭, CSV는 쉼표로 구분 */
export function parseDelimited(text: string): Grid {
  const normalized = text.replace(/\r\n?/g, "\n").replace(/\n+$/, "");
  if (!normalized.trim()) return [];
  const firstLine = normalized.split("\n", 1)[0];
  const delimiter = firstLine.includes("\t") ? "\t" : firstLine.includes(";") && !firstLine.includes(",") ? ";" : ",";

  const rows: Grid = [];
  let row: Cell[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];
    if (quoted) {
      if (ch === '"' && normalized[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        quoted = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"' && cell === "") {
      quoted = true;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  row.push(cell);
  rows.push(row);
  return rows.filter((r) => r.some((c) => String(c ?? "").trim() !== ""));
}

const norm = (c: Cell) => String(c ?? "").trim().toLowerCase().replace(/\s+/g, " ");

/** 앞쪽 10줄에서 머리글 행을 찾아 열 역할을 자동 연결 */
export function detectColumns(grid: Grid): { headerRow: number | null; mapping: ColumnMapping } {
  let best = { headerRow: null as number | null, mapping: emptyMapping(), hits: 0 };
  for (let r = 0; r < Math.min(grid.length, 10); r++) {
    const mapping = emptyMapping();
    let hits = 0;
    grid[r].forEach((cell, c) => {
      const text = norm(cell);
      if (!text || typeof cell === "number") return;
      // 더 구체적인 역할부터 확인 (예: "unit price"가 "unit"으로 잡히지 않도록)
      const order: ColumnRole[] = ["unitCost", "amount", "qty", "category", "basis", "spec", "unit", "name"];
      for (const key of order) {
        const role = COLUMN_ROLES.find((x) => x.key === key)!;
        if (mapping[key] === null && role.keywords.some((k) => text === k || text.includes(k))) {
          mapping[key] = c;
          hits++;
          break;
        }
      }
    });
    if (hits > best.hits) best = { headerRow: r, mapping, hits };
  }
  if (best.hits >= 2) return { headerRow: best.headerRow, mapping: best.mapping };

  // 머리글이 없으면: 첫 번째 글자 열 = 항목명, 마지막 숫자 열 = 단가로 추정
  const mapping = emptyMapping();
  const sample = grid[0] ?? [];
  const textCol = sample.findIndex((c) => c !== null && parseNumber(c) === null && String(c).trim() !== "");
  const numCols = sample.map((c, i) => (parseNumber(c) !== null ? i : -1)).filter((i) => i >= 0);
  if (textCol >= 0) mapping.name = textCol;
  if (numCols.length >= 2) {
    mapping.qty = numCols[0];
    mapping.unitCost = numCols[1];
  } else if (numCols.length === 1) {
    mapping.unitCost = numCols[0];
  }
  return { headerRow: null, mapping };
}

/** "₩1,234,000", "$1,200.50", "1 234원", 숫자 → number. 숫자가 아니면 null */
export function parseNumber(c: Cell): number | null {
  if (typeof c === "number") return Number.isFinite(c) ? c : null;
  if (c === null || typeof c === "boolean" || c instanceof Date) return null;
  const s = c.replace(/[₩$€,\s]|원|krw|usd/gi, "");
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  return Number(s);
}

export function categoryFromText(text: string): CostCategory | null {
  const t = text.toLowerCase();
  if (!t.trim()) return null;
  // "권선 외주 가공"은 외주비, "권선 동선"은 자재비 — 외주 여부를 먼저 본다
  if (/외주|outsourc|가공비|winding (labor|work)/.test(t)) return "winding";
  if (/자재|bom|material|철심|코어|core|동선|알루미늄선|선재|wire|절연|오일|oil|탱크|tank|부싱|bushing/.test(t)) return "material";
  if (/권선|winding|coil/.test(t)) return "winding";
  if (/포장|packing|packag|crate/.test(t)) return "packing";
  if (/물류|운송|운임|통관|freight|logistic|shipping|transport/.test(t)) return "logistics";
  if (/기타|검사|시험|부대|other|test|inspection/.test(t)) return "other";
  return null;
}

function basisFromText(text: string): CostLine["basis"] | null {
  const t = text.toLowerCase();
  if (/건|선적|order|shipment|lot당|per order/.test(t)) return "order";
  if (/대당|대|unit|ea|per unit/.test(t)) return "unit";
  return null;
}

export type ImportRow = {
  index: number; // 원본 행 번호 (0부터)
  include: boolean;
  line: Omit<CostLine, "id">;
  issues: string[];
};

/** 표 + 열 연결 → 원가 항목 후보 (미리보기용) */
export function buildImportRows(
  grid: Grid,
  headerRow: number | null,
  mapping: ColumnMapping,
  defaultCategory: CostCategory,
): ImportRow[] {
  const get = (row: Cell[], role: ColumnRole) => (mapping[role] === null ? null : row[mapping[role]!] ?? null);
  const rows: ImportRow[] = [];

  grid.forEach((row, index) => {
    if (headerRow !== null && index <= headerRow) return;
    const issues: string[] = [];
    const name = String(get(row, "name") ?? "").trim();
    const qtyRaw = get(row, "qty");
    const qty = qtyRaw === null || String(qtyRaw).trim() === "" ? 1 : parseNumber(qtyRaw);
    let unitCost = parseNumber(get(row, "unitCost"));
    const amount = parseNumber(get(row, "amount"));
    if (unitCost === null && amount !== null) unitCost = qty ? amount / qty : amount;

    const categoryText = String(get(row, "category") ?? "");
    const category = categoryFromText(categoryText) ?? categoryFromText(name) ?? defaultCategory;
    const basis =
      basisFromText(String(get(row, "basis") ?? "")) ?? (category === "logistics" ? "order" : "unit");

    if (!name) issues.push("항목명 없음");
    if (qty === null) issues.push("수량이 숫자가 아님");
    if (unitCost === null) issues.push("단가를 읽을 수 없음");

    // 합계·소계 행은 기본 제외
    const isTotalRow = /^(합계|소계|총계|total|subtotal)/i.test(name);
    rows.push({
      index,
      include: issues.length === 0 && !isTotalRow,
      line: {
        category,
        name,
        spec: String(get(row, "spec") ?? "").trim(),
        qty: qty ?? 0,
        unit: String(get(row, "unit") ?? "").trim() || (basis === "order" ? "건" : "ea"),
        unitCost: unitCost !== null ? Math.round(unitCost * 100) / 100 : 0,
        basis,
      },
      issues: isTotalRow ? [...issues, "합계 행으로 보여 제외"] : issues,
    });
  });
  return rows;
}

export function columnLabels(grid: Grid, headerRow: number | null): string[] {
  const width = Math.max(0, ...grid.map((r) => r.length));
  return Array.from({ length: width }, (_, c) => {
    const letter = String.fromCharCode(65 + (c % 26));
    const header = headerRow !== null ? String(grid[headerRow]?.[c] ?? "").trim() : "";
    return header ? `${letter}열 · ${header}` : `${letter}열`;
  });
}
