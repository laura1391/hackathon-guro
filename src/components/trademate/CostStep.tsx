"use client";

import { useState, useTransition } from "react";
import { approveTemplateUpdate, fetchTemplates, saveNewTemplate } from "@/app/cost-tables/actions";
import type { ProductSpec, RfqAnalysis } from "@/lib/rfq/schema";
import { costWarnings, type CostWarning } from "@/lib/quote/calc";
import { describeScope } from "@/lib/quote/incoterms";
import { describeChange, diffLines } from "@/lib/quote/diff";
import { loopRadialOf, parseKva, phaseOf, productTypeOf, rankCostTables, windingOf } from "@/lib/quote/match";
import { templateToInput, type CostSheet, type CostTemplate, type CostTemplateInput } from "@/lib/quote/types";
import { CostLinesTable } from "@/components/costs/CostLinesTable";
import { ImportDialog } from "@/components/costs/ImportDialog";
import { ChangeList, formatDateTime } from "@/components/costs/TemplateManager";
import { Badge, Button, Card, ErrorMessage, inputClass, Modal, Notice, NumberInput } from "@/components/ui";
import { sheetFromTemplate } from "./sheets";

/**
 * view = "load": STEP 4. 제품별 원가표 불러오기 (원가표 선택 · 수량 · 불러온 원가 확인)
 * view = "edit": STEP 5. 원가 수정 및 자동 계산 (원가 항목 수정 · 누락 경고 · 기준 원가표 반영)
 */
export function CostStep({
  view,
  spec,
  sheets,
  templates,
  onSheetsChange,
  onTemplatesChange,
  onBack,
  onNext,
}: {
  view: "load" | "edit";
  spec: RfqAnalysis;
  sheets: CostSheet[];
  templates: CostTemplate[];
  onSheetsChange: (sheets: CostSheet[]) => void;
  onTemplatesChange: (templates: CostTemplate[]) => void;
  /** 없으면 아래 이동 버튼을 그리지 않는다 (같은 단계의 다른 화면이 버튼을 가진 경우) */
  onBack?: () => void;
  onNext?: () => void;
}) {
  const incoterms = spec.commercial.incoterms.value;

  function updateSheet(index: number, patch: Partial<CostSheet>) {
    onSheetsChange(sheets.map((s, i) => (i === index ? { ...s, ...patch } : s)));
  }

  async function refreshTemplates(): Promise<CostTemplate[]> {
    const res = await fetchTemplates();
    if (res.ok) onTemplatesChange(res.data);
    return res.ok ? res.data : templates;
  }

  return (
    <div className="space-y-6">
      {view === "load" ? (
        <Notice>
          제품 · 사양에 가장 가까운 기준 원가표를 자동으로 불러왔습니다. 원가표와 주문 수량을 확인하고, 금액 수정은 다음 단계에서
          하세요.
        </Notice>
      ) : (
        <Notice>
          견적에서 수정한 원가는 <strong>이 견적에만</strong> 적용되며 기준 원가표는 바뀌지 않습니다. 기준 원가표를 바꾸려면
          &lsquo;기준 원가표 업데이트&rsquo;에서 변경 내용을 확인하고 승인하세요.
        </Notice>
      )}

      {spec.products.map((product, index) => {
        const sheet = sheets[index];
        if (!sheet) return null;
        return (
          <ProductCostCard
            key={index}
            view={view}
            index={index}
            total={spec.products.length}
            product={product}
            sheet={sheet}
            templates={templates}
            incoterms={incoterms}
            onChange={(patch) => updateSheet(index, patch)}
            refreshTemplates={refreshTemplates}
          />
        );
      })}

      {onBack && onNext && (
        <div className="flex flex-wrap justify-between gap-2">
          <Button onClick={onBack}>← 누락 정보 확인</Button>
          <Button variant="primary" onClick={onNext}>
            다음: 원가 수정 및 자동 계산 →
          </Button>
        </div>
      )}
    </div>
  );
}

function ProductCostCard({
  view,
  index,
  total,
  product,
  sheet,
  templates,
  incoterms,
  onChange,
  refreshTemplates,
}: {
  view: "load" | "edit";
  index: number;
  total: number;
  product: ProductSpec;
  sheet: CostSheet;
  templates: CostTemplate[];
  incoterms: string | null;
  onChange: (patch: Partial<CostSheet>) => void;
  refreshTemplates: () => Promise<CostTemplate[]>;
}) {
  const [showImport, setShowImport] = useState(false);
  const [dialog, setDialog] = useState<"update" | "saveNew" | null>(null);
  const [note, setNote] = useState("");
  const [newName, setNewName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const ranked = rankCostTables(product, templates);
  const selected = ranked.find((m) => m.table.id === sheet.templateId);
  const template = selected?.table;
  const baseChanged = template && sheet.templateUpdatedAt && template.updatedAt !== sheet.templateUpdatedAt;
  const changes = template ? diffLines(template.lines, sheet.lines) : [];
  const warnings = costWarnings(sheet, incoterms);

  const specSummary = [
    product.product_type.value,
    product.capacity.value,
    product.primary_voltage.value && product.secondary_voltage.value
      ? `${product.primary_voltage.value} / ${product.secondary_voltage.value}`
      : null,
    product.winding_material.value,
    product.cooling.value,
    product.loop_radial.value,
  ]
    .filter(Boolean)
    .join(" · ");

  function load(templateId: string | null) {
    const t = templates.find((x) => x.id === templateId);
    onChange(sheetFromTemplate(t, incoterms));
    setNotice(null);
  }

  function approveUpdate() {
    if (!template) return;
    setError(null);
    startTransition(async () => {
      const res = await approveTemplateUpdate(
        template.id,
        { ...templateToInput(template), lines: sheet.lines },
        { source: "quote", note, expectedUpdatedAt: sheet.templateUpdatedAt ?? undefined },
      );
      if (!res.ok) return setError(res.message);
      await refreshTemplates();
      // 반영된 기준 원가표와 같은 내용으로 다시 연결 (줄 id 동기화)
      onChange({ templateUpdatedAt: res.data.template.updatedAt, lines: res.data.template.lines.map((l) => ({ ...l })) });
      setDialog(null);
      setNote("");
      setNotice(`기준 원가표 '${template.name}'를 업데이트했습니다. (변경 ${res.data.changes.length}건)`);
    });
  }

  function saveAsNew() {
    setError(null);
    startTransition(async () => {
      const input: CostTemplateInput = {
        name: newName.trim(),
        productType: template?.productType ?? productTypeOf(product.product_type.value ?? product.product_name) ?? "other",
        capacityKva: parseKva(product.capacity.value) ?? template?.capacityKva ?? 0,
        phase: phaseOf(product.phase.value) ?? template?.phase ?? 3,
        primaryVoltage: product.primary_voltage.value ?? template?.primaryVoltage ?? "",
        secondaryVoltage: product.secondary_voltage.value ?? template?.secondaryVoltage ?? "",
        windingMaterial: windingOf(product.winding_material.value) ?? template?.windingMaterial ?? "copper",
        cooling: product.cooling.value ?? template?.cooling ?? "",
        loopRadial: loopRadialOf(product.loop_radial.value) ?? template?.loopRadial ?? null,
        currency: sheet.currency,
        note: template ? `'${template.name}' 기반, 견적에서 저장` : "견적에서 저장",
        lines: sheet.lines,
      };
      const res = await saveNewTemplate(input, "quote", note);
      if (!res.ok) return setError(res.message);
      await refreshTemplates();
      onChange({ templateId: res.data.id, templateUpdatedAt: res.data.updatedAt, lines: res.data.lines.map((l) => ({ ...l })) });
      setDialog(null);
      setNote("");
      setNotice(`새 원가표 '${res.data.name}'로 저장했습니다.`);
    });
  }

  return (
    <Card
      title={`${view === "load" ? "기준 원가표" : "원가 항목"}${total > 1 ? ` — 제품 ${index + 1}` : ""}`}
      description={specSummary || "사양 정보 없음"}
      actions={
        <>
          <Badge tone="info">통화 {sheet.currency}</Badge>
          {view === "edit" && (
            <Button size="sm" onClick={() => setShowImport(true)}>
              Excel 가져오기
            </Button>
          )}
        </>
      }
    >
      {view === "edit" && (
        <div className="flex flex-wrap items-end justify-between gap-3 rounded-lg bg-slate-50 p-3">
          <p className="text-xs text-slate-600">
            기준 원가표: <strong className="text-slate-900">{template?.name ?? "없음 (직접 입력)"}</strong>
            <span className="text-slate-400"> · 원가표를 바꾸려면 이전 단계(원가표 불러오기)로</span>
          </p>
          <label className="flex items-center gap-2 whitespace-nowrap text-xs font-medium text-slate-500">
            주문 수량
            <NumberInput
              className="w-24"
              min={1}
              value={sheet.quantity}
              onValueChange={(v) => onChange({ quantity: Math.max(1, Math.round(v)) })}
            />
          </label>
        </div>
      )}

      {/* spec 4-3. 기존 원가표 불러오기 */}
      {view === "load" && (
      <div className="grid gap-4 rounded-lg bg-slate-50 p-4 sm:grid-cols-[1fr_10rem]">
        <div>
          <label className="text-xs font-medium text-zinc-500" htmlFor={`table-${index}`}>
            기준 원가표 (제품 · 사양에 가장 가까운 원가표를 자동으로 불러왔습니다)
          </label>
          <div className="mt-1 flex gap-2">
            <select
              id={`table-${index}`}
              value={sheet.templateId ?? ""}
              onChange={(e) => {
                if (confirm("원가표를 바꾸면 이 견적에서 수정한 원가 항목이 초기화됩니다. 계속할까요?")) {
                  load(e.target.value || null);
                }
              }}
              className={inputClass}
            >
              <option value="">원가표 없이 직접 입력</option>
              {ranked.map((m, i) => (
                <option key={m.table.id} value={m.table.id}>
                  {i === 0 && m.score > 0 ? "★ " : ""}
                  {m.table.name}
                </option>
              ))}
            </select>
            <Button
              size="sm"
              onClick={() => {
                if (confirm("기준 원가표의 현재 값으로 다시 불러올까요? 이 견적에서 수정한 내용은 사라집니다.")) load(sheet.templateId);
              }}
            >
              다시 불러오기
            </Button>
          </div>
          {selected ? (
            <div className="mt-2 flex flex-wrap items-center gap-1">
              {selected.reasons.map((r) => (
                <Badge key={r.text} tone={r.ok ? "ok" : "missing"}>
                  {r.ok ? "✓" : "≠"} {r.text}
                </Badge>
              ))}
              <span className="text-xs text-zinc-500">
                · 기준 원가표 마지막 수정 {formatDateTime(selected.table.updatedAt)}
                {selected.table.note && ` · ${selected.table.note}`}
              </span>
            </div>
          ) : (
            <p className="mt-2 text-xs text-orange-700 dark:text-orange-300">
              {templates.length === 0
                ? "저장된 원가표가 없습니다. 원가표 관리에서 등록하거나 아래에 직접 입력하세요."
                : "사양과 일치하는 원가표가 없습니다. 비슷한 원가표를 고르거나 항목을 직접 입력하세요."}
            </p>
          )}
          {baseChanged && (
            <p className="mt-2 text-xs text-orange-700 dark:text-orange-300">
              이 견적에 불러온 뒤 기준 원가표가 수정되었습니다. 최신 값을 쓰려면 &lsquo;다시 불러오기&rsquo;를 누르세요.
            </p>
          )}
        </div>
        <label className="text-xs font-medium text-zinc-500">
          주문 수량
          <NumberInput
            className="mt-1"
            min={1}
            value={sheet.quantity}
            onValueChange={(v) => onChange({ quantity: Math.max(1, Math.round(v)) })}
          />
          <span className="mt-1 block font-normal">사양: {product.quantity.value ?? "정보 없음"}</span>
        </label>
      </div>
      )}

      <p className="mt-4 text-xs text-zinc-500">
        <Badge tone="info">인코텀즈 {incoterms ?? "미정"}</Badge> {describeScope(incoterms)}
      </p>

      {/* spec 5. 원가 항목 수정 및 자동 계산 (불러오기 단계에서는 읽기 전용) */}
      <div className="mt-4">
        <CostLinesTable
          lines={sheet.lines}
          currency={sheet.currency}
          quantity={sheet.quantity}
          incoterms={incoterms}
          onChange={(lines) => onChange({ lines })}
          readOnly={view === "load"}
        />
      </div>

      {/* spec 5-3. 원가 누락 항목 경고 */}
      <CostWarnings warnings={warnings} />

      {/* 기준 원가표와 차이 · 반영 */}
      {view === "edit" && (
      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-zinc-200 pt-4">
        {template ? (
          changes.length > 0 ? (
            <Badge tone="missing">기준 원가표와 다른 항목 {changes.length}건 (이 견적에만 적용)</Badge>
          ) : (
            <Badge tone="ok">기준 원가표와 동일</Badge>
          )
        ) : (
          <Badge tone="info">기준 원가표 없음</Badge>
        )}
        <span className="flex-1" />
        {template && changes.length > 0 && (
          <Button size="sm" onClick={() => setDialog("update")}>
            기준 원가표 업데이트…
          </Button>
        )}
        <Button
          size="sm"
          onClick={() => {
            setNewName(
              [product.product_type.value ?? template?.name ?? "새 원가표", product.capacity.value].filter(Boolean).join(" "),
            );
            setDialog("saveNew");
          }}
        >
          새 원가표로 저장…
        </Button>
      </div>
      )}
      {notice && <p className="mt-2 text-sm text-emerald-700">{notice}</p>}

      {showImport && (
        <ImportDialog
          currency={sheet.currency}
          onClose={() => setShowImport(false)}
          onConfirm={(lines, mode) => {
            onChange({ lines: mode === "replace" ? lines : [...sheet.lines, ...lines] });
            setShowImport(false);
          }}
        />
      )}

      {dialog === "update" && template && (
        <Modal
          title={`기준 원가표 업데이트 승인 — ${template.name}`}
          onClose={() => setDialog(null)}
          footer={
            <>
              <Button onClick={() => setDialog(null)}>취소</Button>
              <Button variant="primary" onClick={approveUpdate} disabled={pending}>
                {pending ? "반영 중…" : "승인하고 기준 원가표에 반영"}
              </Button>
            </>
          }
        >
          <Notice>
            아래 변경 내용이 기준 원가표에 저장되어, 앞으로 이 원가표를 불러오는 모든 견적에 적용됩니다.
          </Notice>
          <ChangeList changes={changes.map(describeChange)} />
          <label className="mt-4 block text-xs text-zinc-500">
            변경 메모 (이력에 기록)
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="예: 동 단가 인상 반영" className={`${inputClass} mt-1`} />
          </label>
          {error && (
            <div className="mt-3">
              <ErrorMessage>{error}</ErrorMessage>
            </div>
          )}
        </Modal>
      )}

      {dialog === "saveNew" && (
        <Modal
          title="이 원가를 새 원가표로 저장"
          onClose={() => setDialog(null)}
          footer={
            <>
              <Button onClick={() => setDialog(null)}>취소</Button>
              <Button variant="primary" onClick={saveAsNew} disabled={pending || !newName.trim()}>
                {pending ? "저장 중…" : "저장"}
              </Button>
            </>
          }
        >
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            현재 원가 항목으로 새 기준 원가표를 만듭니다. 제품 사양은 분석 결과에서 가져오며, 원가표 관리에서 수정할 수
            있습니다.
          </p>
          <label className="mt-4 block text-xs text-zinc-500">
            원가표 이름
            <input value={newName} onChange={(e) => setNewName(e.target.value)} className={`${inputClass} mt-1`} />
          </label>
          <label className="mt-3 block text-xs text-zinc-500">
            메모 (이력에 기록)
            <input value={note} onChange={(e) => setNote(e.target.value)} className={`${inputClass} mt-1`} />
          </label>
          {error && (
            <div className="mt-3">
              <ErrorMessage>{error}</ErrorMessage>
            </div>
          )}
        </Modal>
      )}
    </Card>
  );
}

export function CostWarnings({ warnings }: { warnings: CostWarning[] }) {
  if (warnings.length === 0) return null;
  return (
    <ul className="mt-4 space-y-1 rounded-md border border-orange-200 bg-orange-50 p-3 text-sm dark:border-orange-900 dark:bg-orange-950/40">
      {warnings.map((w) => (
        <li
          key={w.text}
          className={w.level === "warn" ? "text-orange-800 dark:text-orange-200" : "text-zinc-600 dark:text-zinc-400"}
        >
          {w.level === "warn" ? "⚠ " : "ⓘ "}
          {w.text}
        </li>
      ))}
    </ul>
  );
}
