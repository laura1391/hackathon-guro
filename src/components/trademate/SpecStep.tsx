"use client";

import {
  COMMERCIAL_FIELDS,
  listOpenItems,
  PRODUCT_FIELDS,
  type CommercialFieldKey,
  type ProductFieldKey,
  type ProductSpec,
  type RfqAnalysis,
  type SpecField,
} from "@/lib/rfq/schema";
import { Badge, Button, Card, inputClass, Notice } from "@/components/ui";

/** 값을 수정하면 사용자가 확인한 것으로 보고 상태를 갱신 */
function editField(value: string): SpecField {
  const v = value.trim() === "" ? null : value;
  return { value: v, status: v ? "provided" : "missing", note: null };
}

const STATUS_BADGE = {
  provided: <Badge tone="ok">입력 완료</Badge>,
  missing: <Badge tone="missing">정보 누락</Badge>,
  unclear: <Badge tone="warn">⚠ 확인 필요</Badge>,
} as const;

function OpenCountBadges({ spec }: { spec: RfqAnalysis }) {
  const openItems = listOpenItems(spec);
  const missingCount = openItems.filter((i) => i.status === "missing").length;
  const unclearCount = openItems.filter((i) => i.status === "unclear").length;
  if (openItems.length === 0) return <Badge tone="ok">✓ 모든 필수 정보 입력 완료</Badge>;
  return (
    <>
      {missingCount > 0 && <Badge tone="missing">정보 누락 {missingCount}</Badge>}
      {unclearCount > 0 && <Badge tone="warn">⚠ 확인 필요 {unclearCount}</Badge>}
    </>
  );
}

/** STEP 2. AI 제품 사양 분석 결과 확인 */
export function SpecStep({
  spec,
  isDemo,
  onChange,
  onBack,
  onNext,
}: {
  spec: RfqAnalysis;
  isDemo: boolean;
  onChange: (spec: RfqAnalysis) => void;
  onBack: () => void;
  onNext: () => void;
}) {
  function setProductField(index: number, key: ProductFieldKey, field: SpecField) {
    const products = spec.products.map((p, i) => (i === index ? { ...p, [key]: field } : p));
    onChange({ ...spec, products });
  }

  function setProduct(index: number, patch: Partial<ProductSpec>) {
    const products = spec.products.map((p, i) => (i === index ? { ...p, ...patch } : p));
    onChange({ ...spec, products });
  }

  function setCommercialField(key: CommercialFieldKey, field: SpecField) {
    onChange({ ...spec, commercial: { ...spec.commercial, [key]: field } });
  }

  return (
    <div className="space-y-6">
      {isDemo && (
        <Notice>
          샘플 문의에 대해 미리 저장해 둔 분석 결과(데모)입니다. 올바른 AI API 키가 설정되어 있으면 &lsquo;AI
          분석하기&rsquo;로 실제 AI 분석 결과를 볼 수 있습니다.
        </Notice>
      )}
      <Card
        title="AI 분석 결과"
        description="AI가 추출한 내용은 직접 수정할 수 있습니다. 문의에 없는 정보는 임의로 채우지 않고 '정보 없음'으로 둡니다."
        actions={
          <>
            {isDemo && <Badge tone="info">데모 결과</Badge>}
            <OpenCountBadges spec={spec} />
          </>
        }
      >
        <p className="rounded-lg bg-slate-50 p-3 text-sm leading-relaxed text-slate-800">{spec.summary_ko}</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-4">
          {(
            [
              ["company", "회사"],
              ["contact_name", "담당자"],
              ["country", "국가"],
              ["email", "이메일"],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="text-xs text-zinc-500">
              {label}
              <input
                value={spec.buyer[key] ?? ""}
                placeholder="정보 없음"
                onChange={(e) =>
                  onChange({ ...spec, buyer: { ...spec.buyer, [key]: e.target.value || null } })
                }
                className={`${inputClass} mt-1`}
              />
            </label>
          ))}
        </div>
      </Card>

      {spec.products.map((product, index) => (
        <Card
          key={index}
          title={
            spec.products.length > 1
              ? `제품 ${index + 1}${product.product_name ? ` · ${product.product_name}` : ""}`
              : `제품 사양${product.product_name ? ` · ${product.product_name}` : ""}`
          }
        >
          <FieldTable
            rows={PRODUCT_FIELDS.map((f) => ({
              key: f.key,
              label: f.label,
              hint: f.hint,
              required: f.required,
              field: product[f.key],
            }))}
            onEdit={(key, field) => setProductField(index, key as ProductFieldKey, field)}
          />
          <label className="mt-4 block text-xs text-zinc-500">
            기타 사양 (한 줄에 하나)
            <textarea
              value={product.other_specs.join("\n")}
              onChange={(e) =>
                setProduct(index, {
                  // 빈 줄은 버리되, 입력 중인 마지막 줄(엔터 직후)은 유지
                  other_specs: e.target.value.split("\n").filter((l, i, arr) => l.trim() || i === arr.length - 1),
                })
              }
              rows={Math.max(2, product.other_specs.length + 1)}
              placeholder="예: UL listed, DOE 2016 efficiency"
              className={`${inputClass} mt-1`}
            />
          </label>
        </Card>
      ))}

      <Card title="거래 조건">
        <FieldTable
          rows={COMMERCIAL_FIELDS.map((f) => ({
            key: f.key,
            label: f.label,
            hint: f.hint,
            required: f.required,
            field: spec.commercial[f.key],
          }))}
          onEdit={(key, field) => setCommercialField(key as CommercialFieldKey, field)}
        />
      </Card>

      <div className="flex flex-wrap justify-between gap-2">
        <Button onClick={onBack}>← 문의 입력</Button>
        <Button variant="primary" onClick={onNext}>
          다음: 누락 정보 확인 →
        </Button>
      </div>
    </div>
  );
}

const STATUS_STYLE = {
  provided: { box: "border-emerald-200 bg-emerald-50", icon: "✓", text: "text-emerald-800", label: "입력 완료" },
  missing: { box: "border-orange-200 bg-orange-50", icon: "!", text: "text-orange-800", label: "정보 누락" },
  unclear: { box: "border-amber-300 bg-amber-50", icon: "⚠", text: "text-amber-900", label: "확인 필요" },
} as const;

/**
 * STEP 3. 견적 필수 정보 누락 확인 (기능 3)
 * 입력 완료는 초록, 누락은 주황, 확인 필요는 별도 경고 표시. 누락 · 확인 필요 항목은 바로 입력할 수 있다.
 */
export function ChecklistStep({ spec, onChange }: { spec: RfqAnalysis; onChange: (spec: RfqAnalysis) => void }) {
  const openItems = listOpenItems(spec);
  const groups: { title: string; items: { label: string; field: SpecField }[] }[] = [
    ...spec.products.map((product, i) => ({
      title: spec.products.length > 1 ? `제품 ${i + 1}` : "제품 사양",
      items: PRODUCT_FIELDS.filter((f) => f.required).map((f) => ({ label: f.label, field: product[f.key] })),
    })),
    {
      title: "거래 조건",
      items: COMMERCIAL_FIELDS.filter((f) => f.required).map((f) => ({ label: f.label, field: spec.commercial[f.key] })),
    },
  ];
  const all = groups.flatMap((g) => g.items);
  const done = all.filter((i) => i.field.status === "provided").length;

  function edit(item: (typeof openItems)[number], field: SpecField) {
    if (item.productIndex === null) {
      onChange({ ...spec, commercial: { ...spec.commercial, [item.key]: field } });
    } else {
      const products = spec.products.map((p, i) => (i === item.productIndex ? { ...p, [item.key]: field } : p));
      onChange({ ...spec, products });
    }
  }

  return (
    <div className="space-y-6">
      <Card
        title="견적 필수 정보 체크리스트"
        description="견적 작성에 필요한 정보가 모두 있는지 확인합니다."
        actions={<OpenCountBadges spec={spec} />}
      >
        <div className="mb-4">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>확인 완료 {done} / {all.length}</span>
            <span>{Math.round((done / Math.max(all.length, 1)) * 100)}%</span>
          </div>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${(done / Math.max(all.length, 1)) * 100}%` }} />
          </div>
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          {groups.map((g) => (
            <div key={g.title}>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{g.title}</h3>
              <ul className="grid gap-1.5 sm:grid-cols-2">
                {g.items.map(({ label, field }) => {
                  const s = STATUS_STYLE[field.status];
                  return (
                    <li key={label} className={`flex items-start gap-2 rounded-lg border px-2.5 py-2 text-sm ${s.box}`}>
                      <span
                        aria-hidden
                        className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${s.text} bg-white`}
                      >
                        {s.icon}
                      </span>
                      <span className="min-w-0">
                        <span className="block font-medium text-slate-800">{label}</span>
                        <span className={`block truncate text-xs ${s.text}`} title={field.value ?? undefined}>
                          {field.status === "provided" ? field.value : `${s.label}${field.value ? ` — ${field.value}` : ""}`}
                        </span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      </Card>

      {openItems.length > 0 ? (
        <Card
          title="누락 · 확인 필요 항목 바로 입력"
          description="바이어에게 확인한 값이 있으면 입력하세요. 모르는 정보는 비워 두고 아래 추가 문의 이메일로 요청합니다."
        >
          <FieldTable
            rows={openItems.map((item) => ({
              key: `${item.productIndex ?? "c"}:${item.key}`,
              label: `${item.scope === "거래 조건" || spec.products.length > 1 ? `[${item.scope}] ` : ""}${item.label}`,
              hint: [...PRODUCT_FIELDS, ...COMMERCIAL_FIELDS].find((f) => f.key === item.key)?.hint ?? "",
              required: true,
              field: { value: item.value, status: item.status, note: item.note },
            }))}
            onEdit={(key, field) => {
              const item = openItems.find((i) => `${i.productIndex ?? "c"}:${i.key}` === key);
              if (item) edit(item, field);
            }}
          />
        </Card>
      ) : (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          ✓ 견적에 필요한 정보가 모두 확인되었습니다. 필요하면 아래에서 접수 회신 이메일을 만들고, 원가표 불러오기로 넘어가세요.
        </p>
      )}
    </div>
  );
}

function FieldTable({
  rows,
  onEdit,
}: {
  rows: { key: string; label: string; hint: string; required: boolean; field: SpecField }[];
  onEdit: (key: string, field: SpecField) => void;
}) {
  return (
    <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
      {rows.map(({ key, label, hint, required, field }) => (
        <div key={key} className="grid gap-2 py-2 sm:grid-cols-[8rem_1fr_7rem] sm:items-center">
          <span className="text-sm text-zinc-600 dark:text-zinc-400">
            {label}
            {!required && <span className="ml-1 text-xs text-zinc-400">(선택)</span>}
          </span>
          <div>
            <input
              aria-label={label}
              value={field.value ?? ""}
              placeholder={`정보 없음 — ${hint}`}
              onChange={(e) => onEdit(key, editField(e.target.value))}
              className={`${inputClass} ${
                field.status === "unclear"
                  ? "border-amber-400 bg-amber-50/50"
                  : field.status === "missing" && required
                    ? "border-orange-300 dark:border-orange-800"
                    : ""
              }`}
            />
            {field.status === "unclear" && field.note && (
              <p className="mt-1 text-xs text-amber-800">⚠ {field.note}</p>
            )}
          </div>
          <div className="flex items-center gap-1 sm:justify-end">
            {field.status === "missing" && !required ? (
              <Badge tone="info">정보 없음</Badge>
            ) : (
              STATUS_BADGE[field.status]
            )}
            {field.status === "unclear" && field.value && (
              <Button
                size="sm"
                variant="ghost"
                title="현재 값으로 확인 완료 처리"
                onClick={() => onEdit(key, { value: field.value, status: "provided", note: null })}
              >
                ✓
              </Button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
