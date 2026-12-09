"use client";

import { useMemo, useState } from "react";
import {
  buildImportRows,
  COLUMN_ROLES,
  columnLabels,
  detectColumns,
  parseDelimited,
  type ColumnMapping,
  type Grid,
  type ImportRow,
} from "@/lib/quote/import";
import { formatMoney } from "@/lib/quote/calc";
import { COST_CATEGORIES, type CostCategory, type CostLine, type Currency } from "@/lib/quote/types";
import { Badge, Button, ErrorMessage, inputClass, Modal, Notice } from "@/components/ui";
import { newLineId } from "./CostLinesTable";

type Source = { kind: "paste" } | { kind: "file"; fileName: string; sheets: { name: string; grid: Grid }[]; sheetIndex: number };

/**
 * Excel 붙여넣기 / Excel·CSV 업로드 (spec 4-4).
 * 자동 인식 결과는 미리보기로만 보여주고, 사용자가 '반영'을 눌러야 원가 항목에 들어간다.
 */
export function ImportDialog({
  currency,
  onClose,
  onConfirm,
}: {
  currency: Currency;
  onClose: () => void;
  onConfirm: (lines: CostLine[], mode: "append" | "replace") => void;
}) {
  const [source, setSource] = useState<Source>({ kind: "paste" });
  const [pasted, setPasted] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [mappingOverride, setMappingOverride] = useState<{ headerRow: number | null; mapping: ColumnMapping } | null>(null);
  const [defaultCategory, setDefaultCategory] = useState<CostCategory>("material");
  const [rowEdits, setRowEdits] = useState<Record<number, Partial<Pick<ImportRow, "include">> & { category?: CostCategory }>>({});
  const [mode, setMode] = useState<"append" | "replace">("append");

  const grid: Grid = useMemo(() => {
    if (source.kind === "paste") return parseDelimited(pasted);
    return source.sheets[source.sheetIndex]?.grid ?? [];
  }, [source, pasted]);

  const detected = useMemo(() => detectColumns(grid), [grid]);
  const { headerRow, mapping } = mappingOverride ?? detected;
  const labels = columnLabels(grid, headerRow);

  const rows = useMemo(() => {
    return buildImportRows(grid, headerRow, mapping, defaultCategory).map((r) => {
      const edit = rowEdits[r.index];
      return {
        ...r,
        include: edit?.include ?? r.include,
        line: { ...r.line, category: edit?.category ?? r.line.category },
      };
    });
  }, [grid, headerRow, mapping, defaultCategory, rowEdits]);

  const selected = rows.filter((r) => r.include);

  function resetDerived() {
    setMappingOverride(null);
    setRowEdits({});
  }

  async function handleFile(file: File) {
    setError(null);
    setLoading(true);
    resetDerived();
    try {
      const name = file.name.toLowerCase();
      if (name.endsWith(".xlsx")) {
        const { default: readXlsxFile } = await import("read-excel-file/browser");
        const sheets = await readXlsxFile(file);
        setSource({
          kind: "file",
          fileName: file.name,
          sheets: sheets.map((s) => ({ name: s.sheet, grid: s.data as Grid })),
          sheetIndex: 0,
        });
      } else if (name.endsWith(".csv") || name.endsWith(".tsv") || name.endsWith(".txt")) {
        const text = await file.text();
        setSource({ kind: "file", fileName: file.name, sheets: [{ name: file.name, grid: parseDelimited(text) }], sheetIndex: 0 });
      } else if (name.endsWith(".xls")) {
        setError("예전 형식(.xls)은 읽을 수 없습니다. Excel에서 '.xlsx' 또는 'CSV'로 다시 저장해 업로드해 주세요.");
      } else {
        setError("Excel(.xlsx) 또는 CSV 파일만 업로드할 수 있습니다.");
      }
    } catch (e) {
      console.error(e);
      setError("파일을 읽지 못했습니다. 파일이 손상되지 않았는지 확인해 주세요.");
    } finally {
      setLoading(false);
    }
  }

  function setRole(role: keyof ColumnMapping, col: number | null) {
    setMappingOverride({ headerRow, mapping: { ...mapping, [role]: col } });
    setRowEdits({});
  }

  function confirm() {
    onConfirm(
      selected.map((r) => ({ ...r.line, id: newLineId() })),
      mode,
    );
  }

  return (
    <Modal
      wide
      title="Excel 원가표 가져오기"
      onClose={onClose}
      footer={
        <>
          <span className="mr-auto self-center text-xs text-zinc-500">
            가져온 내용은 확인 후 반영되며, 저장하기 전까지 기준 원가표는 바뀌지 않습니다.
          </span>
          <select
            aria-label="반영 방식"
            value={mode}
            onChange={(e) => setMode(e.target.value as "append" | "replace")}
            className={`${inputClass} w-auto`}
          >
            <option value="append">기존 항목 뒤에 추가</option>
            <option value="replace">기존 항목 전체 교체</option>
          </select>
          <Button onClick={onClose}>취소</Button>
          <Button variant="primary" disabled={selected.length === 0} onClick={confirm}>
            {selected.length}개 항목 반영
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        {/* 1. 데이터 입력 */}
        <section>
          <div className="mb-2 flex flex-wrap gap-2">
            <Button
              size="sm"
              variant={source.kind === "paste" ? "primary" : "secondary"}
              onClick={() => {
                setSource({ kind: "paste" });
                resetDerived();
              }}
            >
              Excel에서 복사해 붙여넣기
            </Button>
            <label className="cursor-pointer">
              <span
                className={`inline-block rounded-md px-2.5 py-1 text-xs font-medium ${
                  source.kind === "file"
                    ? "bg-blue-600 text-white"
                    : "border border-zinc-300 bg-white hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900"
                }`}
              >
                Excel · CSV 파일 업로드
              </span>
              <input
                type="file"
                accept=".xlsx,.csv,.tsv,.txt,.xls"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleFile(f);
                  e.target.value = "";
                }}
              />
            </label>
          </div>

          {source.kind === "paste" ? (
            <textarea
              aria-label="Excel에서 복사한 원가 데이터"
              value={pasted}
              onChange={(e) => {
                setPasted(e.target.value);
                resetDerived();
              }}
              rows={6}
              placeholder={"Excel에서 원가표 범위(머리글 포함)를 복사해 여기에 붙여넣으세요.\n예) 구분\t항목\t사양\t수량\t단위\t단가"}
              className={`${inputClass} font-mono text-xs`}
            />
          ) : (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <Badge tone="info">{source.fileName}</Badge>
              {source.sheets.length > 1 && (
                <select
                  aria-label="시트 선택"
                  value={source.sheetIndex}
                  onChange={(e) => {
                    setSource({ ...source, sheetIndex: Number(e.target.value) });
                    resetDerived();
                  }}
                  className={`${inputClass} w-auto`}
                >
                  {source.sheets.map((s, i) => (
                    <option key={s.name} value={i}>
                      {s.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}
          {loading && <p className="mt-2 text-sm text-zinc-500">파일을 읽는 중…</p>}
          {error && (
            <div className="mt-2">
              <ErrorMessage>{error}</ErrorMessage>
            </div>
          )}
        </section>

        {grid.length > 0 && (
          <>
            {/* 2. 열 연결 */}
            <section>
              <h3 className="mb-2 text-xs font-semibold text-zinc-500">
                열 연결 {headerRow !== null ? `(머리글: ${headerRow + 1}행)` : "(머리글을 찾지 못해 추정함)"}
              </h3>
              <div className="grid gap-2 sm:grid-cols-4">
                {COLUMN_ROLES.map((role) => (
                  <label key={role.key} className="text-xs text-zinc-500">
                    {role.label}
                    <select
                      value={mapping[role.key] ?? ""}
                      onChange={(e) => setRole(role.key, e.target.value === "" ? null : Number(e.target.value))}
                      className={`${inputClass} mt-1`}
                    >
                      <option value="">— 없음 —</option>
                      {labels.map((l, i) => (
                        <option key={i} value={i}>
                          {l}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
                <label className="text-xs text-zinc-500">
                  머리글 행
                  <select
                    value={headerRow ?? ""}
                    onChange={(e) => {
                      setMappingOverride({ headerRow: e.target.value === "" ? null : Number(e.target.value), mapping });
                      setRowEdits({});
                    }}
                    className={`${inputClass} mt-1`}
                  >
                    <option value="">머리글 없음</option>
                    {grid.slice(0, 10).map((_, i) => (
                      <option key={i} value={i}>
                        {i + 1}행
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-xs text-zinc-500">
                  구분을 알 수 없을 때
                  <select
                    value={defaultCategory}
                    onChange={(e) => setDefaultCategory(e.target.value as CostCategory)}
                    className={`${inputClass} mt-1`}
                  >
                    {COST_CATEGORIES.map((c) => (
                      <option key={c.key} value={c.key}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              {mapping.name === null || (mapping.unitCost === null && mapping.amount === null) ? (
                <div className="mt-2">
                  <Notice>항목명과 단가(또는 금액) 열을 연결해 주세요.</Notice>
                </div>
              ) : null}
            </section>

            {/* 3. 미리보기 */}
            <section>
              <h3 className="mb-2 text-xs font-semibold text-zinc-500">
                미리보기 — {rows.length}행 중 {selected.length}행 선택 (체크한 행만 반영)
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[48rem] text-xs">
                  <thead>
                    <tr className="border-b border-zinc-200 text-left text-zinc-500 dark:border-zinc-800">
                      <th className="w-8 py-1.5" />
                      <th className="py-1.5 pr-2 font-medium">원가 항목</th>
                      <th className="py-1.5 pr-2 font-medium">항목명</th>
                      <th className="py-1.5 pr-2 font-medium">사양</th>
                      <th className="py-1.5 pr-2 text-right font-medium">수량</th>
                      <th className="py-1.5 pr-2 font-medium">단위</th>
                      <th className="py-1.5 pr-2 text-right font-medium">단가</th>
                      <th className="py-1.5 pr-2 font-medium">기준</th>
                      <th className="py-1.5 font-medium">확인</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.index} className={`border-b border-zinc-100 dark:border-zinc-800 ${r.include ? "" : "opacity-50"}`}>
                        <td className="py-1">
                          <input
                            type="checkbox"
                            aria-label={`${r.index + 1}행 반영`}
                            checked={r.include}
                            onChange={(e) => setRowEdits({ ...rowEdits, [r.index]: { ...rowEdits[r.index], include: e.target.checked } })}
                          />
                        </td>
                        <td className="py-1 pr-2">
                          <select
                            aria-label="원가 항목"
                            value={r.line.category}
                            onChange={(e) =>
                              setRowEdits({ ...rowEdits, [r.index]: { ...rowEdits[r.index], category: e.target.value as CostCategory } })
                            }
                            className="rounded border border-zinc-300 bg-transparent px-1 py-0.5 dark:border-zinc-700"
                          >
                            {COST_CATEGORIES.map((c) => (
                              <option key={c.key} value={c.key}>
                                {c.label}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="py-1 pr-2">{r.line.name || "—"}</td>
                        <td className="py-1 pr-2 text-zinc-500">{r.line.spec}</td>
                        <td className="py-1 pr-2 text-right tabular-nums">{r.line.qty.toLocaleString()}</td>
                        <td className="py-1 pr-2">{r.line.unit}</td>
                        <td className="py-1 pr-2 text-right tabular-nums">{formatMoney(r.line.unitCost, currency)}</td>
                        <td className="py-1 pr-2">{r.line.basis === "order" ? "선적 건당" : "대당"}</td>
                        <td className="py-1">
                          {r.issues.length > 0 ? (
                            <span className="text-orange-700 dark:text-orange-300">{r.issues.join(", ")}</span>
                          ) : (
                            <span className="text-emerald-700 dark:text-emerald-300">✓</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </div>
    </Modal>
  );
}
