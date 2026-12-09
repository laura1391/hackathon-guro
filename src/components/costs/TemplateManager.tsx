"use client";

import { useCallback, useEffect, useState, useTransition } from "react";
import {
  approveTemplateUpdate,
  duplicateTemplate,
  fetchRevisions,
  fetchTemplates,
  removeTemplate,
  saveNewTemplate,
} from "@/app/cost-tables/actions";
import { calcCost, formatMoney } from "@/lib/quote/calc";
import { describeChange, diffTemplate } from "@/lib/quote/diff";
import {
  CURRENCIES,
  PRODUCT_TYPES,
  templateToInput,
  type CostTemplate,
  type CostTemplateInput,
  type TemplateRevision,
} from "@/lib/quote/types";
import { Badge, Button, Card, ErrorMessage, inputClass, Modal, Notice, NumberInput } from "@/components/ui";
import { CostLinesTable } from "./CostLinesTable";
import { ImportDialog } from "./ImportDialog";

const SOURCE_LABEL: Record<TemplateRevision["source"], string> = {
  create: "신규 등록",
  edit: "직접 수정",
  copy: "복사로 생성",
  quote: "견적에서 반영",
  import: "Excel 가져오기",
};

export const formatDateTime = (iso: string) =>
  new Date(iso).toLocaleString("ko-KR", { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });

const toInput = templateToInput;

const EMPTY_INPUT: CostTemplateInput = {
  name: "",
  productType: "pad-mounted",
  capacityKva: 0,
  phase: 3,
  primaryVoltage: "",
  secondaryVoltage: "",
  windingMaterial: "copper",
  cooling: "ONAN",
  loopRadial: "loop",
  currency: "KRW",
  note: "",
  lines: [],
};

export function TemplateManager() {
  const [templates, setTemplates] = useState<CostTemplate[] | null>(null);
  const [selectedId, setSelectedId] = useState<string | "new" | null>(null);
  const [draft, setDraft] = useState<CostTemplateInput | null>(null);
  const [imported, setImported] = useState(false);
  const [revisions, setRevisions] = useState<TemplateRevision[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [showImport, setShowImport] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [saveNote, setSaveNote] = useState("");
  const [pending, startTransition] = useTransition();

  const base = templates?.find((t) => t.id === selectedId) ?? null;
  const changes = base && draft ? diffTemplate(toInput(base), draft) : [];
  const dirty = selectedId === "new" ? draft !== null && (draft.name !== "" || draft.lines.length > 0) : changes.length > 0;

  const reload = useCallback(async (keepId?: string | null) => {
    const res = await fetchTemplates();
    if (!res.ok) {
      setError(res.message);
      return;
    }
    setTemplates(res.data);
    if (keepId) {
      const t = res.data.find((x) => x.id === keepId);
      if (t) {
        setDraft(toInput(t));
        const rev = await fetchRevisions(t.id);
        if (rev.ok) setRevisions(rev.data);
      }
    }
  }, []);

  useEffect(() => {
    // 첫 화면 진입 시 저장된 원가표 목록을 불러온다
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void reload();
  }, [reload]);

  function select(id: string | "new") {
    if (dirty && !confirm("저장하지 않은 변경 사항이 있습니다. 버리고 이동할까요?")) return;
    setError(null);
    setMessage(null);
    setImported(false);
    setSelectedId(id);
    if (id === "new") {
      setDraft({ ...EMPTY_INPUT, lines: [] });
      setRevisions([]);
      return;
    }
    const t = templates?.find((x) => x.id === id);
    setDraft(t ? toInput(t) : null);
    setRevisions([]);
    startTransition(async () => {
      const rev = await fetchRevisions(id);
      if (rev.ok) setRevisions(rev.data);
    });
  }

  function save() {
    if (!draft) return;
    setError(null);
    startTransition(async () => {
      if (selectedId === "new") {
        const res = await saveNewTemplate(draft, imported ? "import" : "create", saveNote);
        if (!res.ok) return setError(res.message);
        setConfirming(false);
        setSaveNote("");
        setImported(false);
        setSelectedId(res.data.id);
        await reload(res.data.id);
        setMessage("새 원가표를 저장했습니다.");
      } else if (base) {
        const res = await approveTemplateUpdate(base.id, draft, {
          source: imported ? "import" : "edit",
          note: saveNote,
          expectedUpdatedAt: base.updatedAt,
        });
        if (!res.ok) return setError(res.message);
        setConfirming(false);
        setSaveNote("");
        setImported(false);
        await reload(base.id);
        setMessage(`기준 원가표를 업데이트했습니다. (변경 ${res.data.changes.length}건)`);
      }
    });
  }

  function copy() {
    if (!base) return;
    const name = prompt("복사해서 만들 원가표 이름", `${base.name} (복사본)`);
    if (!name) return;
    startTransition(async () => {
      const res = await duplicateTemplate(base.id, name);
      if (!res.ok) return setError(res.message);
      setSelectedId(res.data.id);
      await reload(res.data.id);
      setMessage("원가표를 복사했습니다. 필요한 항목만 수정해 저장하세요.");
    });
  }

  function remove() {
    if (!base || !confirm(`'${base.name}' 원가표를 삭제할까요? 변경 이력도 함께 삭제됩니다.`)) return;
    startTransition(async () => {
      const res = await removeTemplate(base.id);
      if (!res.ok) return setError(res.message);
      setSelectedId(null);
      setDraft(null);
      await reload();
      setMessage("원가표를 삭제했습니다.");
    });
  }

  const groups = PRODUCT_TYPES.map((p) => ({ ...p, items: (templates ?? []).filter((t) => t.productType === p.key) })).filter(
    (g) => g.items.length > 0,
  );

  return (
    <div className="grid gap-6 lg:grid-cols-[18rem_minmax(0,1fr)]">
      {/* 원가표 목록 */}
      <aside className="space-y-3">
        <Button variant="primary" className="w-full" onClick={() => select("new")}>
          + 새 원가표 등록
        </Button>
        {templates === null && !error && <p className="text-sm text-zinc-500">불러오는 중…</p>}
        {templates?.length === 0 && <p className="text-sm text-zinc-500">저장된 원가표가 없습니다.</p>}
        {groups.map((g) => (
          <div key={g.key}>
            <p className="mb-1 text-xs font-semibold text-zinc-500">{g.label}</p>
            <ul className="space-y-1">
              {g.items.map((t) => (
                <li key={t.id}>
                  <button
                    type="button"
                    onClick={() => select(t.id)}
                    className={`w-full rounded-md border px-3 py-2 text-left text-sm transition-colors ${
                      selectedId === t.id
                        ? "border-blue-600 bg-blue-50 dark:bg-blue-950/40"
                        : "border-zinc-200 bg-white hover:bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-900 dark:hover:bg-zinc-800"
                    }`}
                  >
                    <span className="block font-medium">{t.name}</span>
                    <span className="mt-0.5 block text-xs text-zinc-500">
                      {formatMoney(calcCost({ lines: t.lines, quantity: 1 }).unitCost, t.currency)} · 수정{" "}
                      {formatDateTime(t.updatedAt)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </aside>

      {/* 편집 영역 */}
      <div className="space-y-6">
        {message && (
          <p className="rounded-md bg-emerald-50 p-3 text-sm text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
            {message}
          </p>
        )}
        {error && <ErrorMessage>{error}</ErrorMessage>}

        {!draft ? (
          <div className="flex min-h-64 items-center justify-center rounded-lg border border-dashed border-zinc-300 p-8 text-center text-sm text-zinc-500 dark:border-zinc-700">
            왼쪽에서 원가표를 선택하거나 새 원가표를 등록하세요.
          </div>
        ) : (
          <>
            <Card
              title={selectedId === "new" ? "새 원가표" : "기준 원가표"}
              description={
                base
                  ? `마지막 수정 ${formatDateTime(base.updatedAt)} · 등록 ${formatDateTime(base.createdAt)}`
                  : "제품 · 사양별 기준 원가를 등록합니다."
              }
              actions={
                <>
                  {dirty && <Badge tone="missing">저장 안 됨</Badge>}
                  {base && (
                    <>
                      <Button size="sm" onClick={copy} disabled={pending}>
                        복사해서 새 원가표
                      </Button>
                      <Button size="sm" variant="danger" onClick={remove} disabled={pending}>
                        삭제
                      </Button>
                    </>
                  )}
                </>
              }
            >
              <TemplateMetaForm value={draft} onChange={setDraft} />
            </Card>

            <Card
              title="원가 항목"
              description="Excel 원가표를 복사해 붙여넣거나 파일로 올려 한 번에 입력할 수 있습니다."
              actions={
                <Button size="sm" onClick={() => setShowImport(true)}>
                  Excel 가져오기
                </Button>
              }
            >
              <CostLinesTable lines={draft.lines} currency={draft.currency} onChange={(lines) => setDraft({ ...draft, lines })} />
            </Card>

            <div className="flex flex-wrap justify-end gap-2">
              {base && dirty && (
                <Button onClick={() => setDraft(toInput(base))} disabled={pending}>
                  변경 취소
                </Button>
              )}
              <Button variant="primary" disabled={!dirty || pending} onClick={() => setConfirming(true)}>
                {selectedId === "new" ? "원가표 저장" : "변경 내용 확인 후 저장"}
              </Button>
            </div>

            {base && <RevisionHistory revisions={revisions} />}
          </>
        )}
      </div>

      {showImport && draft && (
        <ImportDialog
          currency={draft.currency}
          onClose={() => setShowImport(false)}
          onConfirm={(lines, mode) => {
            setDraft({ ...draft, lines: mode === "replace" ? lines : [...draft.lines, ...lines] });
            setImported(true);
            setShowImport(false);
          }}
        />
      )}

      {confirming && draft && (
        <Modal
          title={selectedId === "new" ? "새 원가표 저장" : "기준 원가표 업데이트 승인"}
          onClose={() => setConfirming(false)}
          footer={
            <>
              <Button onClick={() => setConfirming(false)}>취소</Button>
              <Button variant="primary" onClick={save} disabled={pending}>
                {pending ? "저장 중…" : selectedId === "new" ? "저장" : "승인하고 업데이트"}
              </Button>
            </>
          }
        >
          {selectedId !== "new" && (
            <>
              <Notice>저장하면 앞으로 이 원가표를 불러오는 모든 견적에 적용됩니다. 변경 내용을 확인해 주세요.</Notice>
              <ChangeList changes={changes.map(describeChange)} />
            </>
          )}
          <label className="mt-4 block text-xs text-zinc-500">
            변경 메모 (이력에 기록)
            <input
              value={saveNote}
              onChange={(e) => setSaveNote(e.target.value)}
              placeholder="예: 2026년 12월 동 단가 인상 반영"
              className={`${inputClass} mt-1`}
            />
          </label>
          {error && (
            <div className="mt-3">
              <ErrorMessage>{error}</ErrorMessage>
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}

export function ChangeList({ changes }: { changes: string[] }) {
  if (changes.length === 0) return <p className="mt-3 text-sm text-zinc-500">변경된 내용이 없습니다.</p>;
  return (
    <ul className="mt-3 max-h-72 space-y-1 overflow-y-auto text-sm">
      {changes.map((c, i) => (
        <li key={i} className="rounded bg-zinc-50 px-2 py-1 dark:bg-zinc-800">
          {c}
        </li>
      ))}
    </ul>
  );
}

function TemplateMetaForm({ value, onChange }: { value: CostTemplateInput; onChange: (v: CostTemplateInput) => void }) {
  const set = <K extends keyof CostTemplateInput>(k: K, v: CostTemplateInput[K]) => onChange({ ...value, [k]: v });
  return (
    <div className="grid gap-3 sm:grid-cols-4">
      <label className="text-xs text-zinc-500 sm:col-span-2">
        원가표 이름
        <input value={value.name} onChange={(e) => set("name", e.target.value)} placeholder="예: Pad-mounted 300kVA (Cu, Loop)" className={`${inputClass} mt-1`} />
      </label>
      <label className="text-xs text-zinc-500">
        제품 종류
        <select value={value.productType} onChange={(e) => set("productType", e.target.value as CostTemplateInput["productType"])} className={`${inputClass} mt-1`}>
          {PRODUCT_TYPES.map((p) => (
            <option key={p.key} value={p.key}>
              {p.label}
            </option>
          ))}
        </select>
      </label>
      <label className="text-xs text-zinc-500">
        용량 (kVA)
        <NumberInput className="mt-1" min={0} step="any" value={value.capacityKva} onValueChange={(v) => set("capacityKva", v)} />
      </label>
      <label className="text-xs text-zinc-500">
        상
        <select value={value.phase} onChange={(e) => set("phase", Number(e.target.value))} className={`${inputClass} mt-1`}>
          <option value={1}>단상</option>
          <option value={3}>3상</option>
        </select>
      </label>
      <label className="text-xs text-zinc-500">
        1차 전압
        <input value={value.primaryVoltage} onChange={(e) => set("primaryVoltage", e.target.value)} placeholder="34.5 kV" className={`${inputClass} mt-1`} />
      </label>
      <label className="text-xs text-zinc-500">
        2차 전압
        <input value={value.secondaryVoltage} onChange={(e) => set("secondaryVoltage", e.target.value)} placeholder="480Y/277 V" className={`${inputClass} mt-1`} />
      </label>
      <label className="text-xs text-zinc-500">
        권선 재질
        <select value={value.windingMaterial} onChange={(e) => set("windingMaterial", e.target.value as CostTemplateInput["windingMaterial"])} className={`${inputClass} mt-1`}>
          <option value="copper">Copper (동)</option>
          <option value="aluminum">Aluminum (알루미늄)</option>
        </select>
      </label>
      <label className="text-xs text-zinc-500">
        냉각 방식
        <input value={value.cooling} onChange={(e) => set("cooling", e.target.value)} placeholder="ONAN" className={`${inputClass} mt-1`} />
      </label>
      <label className="text-xs text-zinc-500">
        Loop / Radial
        <select
          value={value.loopRadial ?? ""}
          onChange={(e) => set("loopRadial", (e.target.value || null) as CostTemplateInput["loopRadial"])}
          className={`${inputClass} mt-1`}
        >
          <option value="">해당 없음</option>
          <option value="loop">Loop</option>
          <option value="radial">Radial</option>
        </select>
      </label>
      <label className="text-xs text-zinc-500">
        통화
        <select value={value.currency} onChange={(e) => set("currency", e.target.value as CostTemplateInput["currency"])} className={`${inputClass} mt-1`}>
          {CURRENCIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </label>
      <label className="text-xs text-zinc-500">
        메모
        <input value={value.note} onChange={(e) => set("note", e.target.value)} className={`${inputClass} mt-1`} />
      </label>
    </div>
  );
}

function RevisionHistory({ revisions }: { revisions: TemplateRevision[] }) {
  return (
    <Card title="변경 이력" description="원가표가 언제, 어떤 경로로, 무엇이 바뀌었는지 기록합니다.">
      {revisions.length === 0 ? (
        <p className="text-sm text-zinc-500">기록이 없습니다.</p>
      ) : (
        <ol className="space-y-3">
          {revisions.map((r) => (
            <li key={r.id} className="border-l-2 border-zinc-200 pl-3 dark:border-zinc-700">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-medium tabular-nums">{formatDateTime(r.createdAt)}</span>
                <Badge tone={r.source === "quote" ? "warn" : "info"}>{SOURCE_LABEL[r.source]}</Badge>
                {r.note && <span className="text-zinc-600 dark:text-zinc-400">{r.note}</span>}
              </div>
              {r.changes.length > 0 && (
                <details className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
                  <summary className="cursor-pointer">변경 {r.changes.length}건</summary>
                  <ul className="mt-1 space-y-0.5">
                    {r.changes.map((c, i) => (
                      <li key={i}>· {describeChange(c)}</li>
                    ))}
                  </ul>
                </details>
              )}
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
