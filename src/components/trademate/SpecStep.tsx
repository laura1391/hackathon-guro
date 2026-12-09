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

export function SpecStep({
  spec,
  isDemo,
  onChange,
  onNext,
  onSkipEmail,
}: {
  spec: RfqAnalysis;
  isDemo: boolean;
  onChange: (spec: RfqAnalysis) => void;
  onNext: () => void;
  onSkipEmail: () => void;
}) {
  const openItems = listOpenItems(spec);
  const missingCount = openItems.filter((i) => i.status === "missing").length;
  const unclearCount = openItems.filter((i) => i.status === "unclear").length;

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
        description="AI가 추출한 내용은 직접 수정할 수 있습니다."
        actions={isDemo ? <Badge tone="info">데모 결과</Badge> : undefined}
      >
        <p className="text-sm leading-relaxed">{spec.summary_ko}</p>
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

      {/* 기능 3. 견적 필수 정보 누락 확인 */}
      <Card
        title="견적 필수 정보 확인"
        actions={
          openItems.length === 0 ? (
            <Badge tone="ok">모든 필수 정보 입력 완료</Badge>
          ) : (
            <>
              {missingCount > 0 && <Badge tone="missing">정보 누락 {missingCount}</Badge>}
              {unclearCount > 0 && <Badge tone="warn">확인 필요 {unclearCount}</Badge>}
            </>
          )
        }
      >
        {openItems.length === 0 ? (
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            견적에 필요한 정보가 모두 확인되었습니다. 회신 이메일을 보내거나 바로 원가 계산으로 넘어가세요.
          </p>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2">
            {openItems.map((item, i) => (
              <li
                key={i}
                className={`rounded-md border p-2.5 text-sm ${
                  item.status === "missing"
                    ? "border-orange-200 bg-orange-50 dark:border-orange-900 dark:bg-orange-950/40"
                    : "border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950/40"
                }`}
              >
                <span className="font-medium">
                  {item.status === "unclear" && "⚠ "}[{item.scope}] {item.label}
                </span>
                <span className="ml-1 text-zinc-600 dark:text-zinc-400">
                  — {item.status === "missing" ? "정보 없음" : item.note ?? "값이 모호함"}
                </span>
              </li>
            ))}
          </ul>
        )}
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

      <div className="flex flex-wrap justify-end gap-2">
        <Button onClick={onSkipEmail}>이메일 없이 원가 계산으로</Button>
        <Button variant="primary" onClick={onNext}>
          {openItems.length > 0 ? "다음: 추가 문의 이메일 작성" : "다음: 회신 이메일 작성"}
        </Button>
      </div>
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
                  ? "border-red-300 dark:border-red-800"
                  : field.status === "missing" && required
                    ? "border-orange-300 dark:border-orange-800"
                    : ""
              }`}
            />
            {field.status === "unclear" && field.note && (
              <p className="mt-1 text-xs text-red-700 dark:text-red-300">⚠ {field.note}</p>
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
