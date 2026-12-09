"use client";

import { useState } from "react";
import { fetchTemplates } from "@/app/cost-tables/actions";
import type { ReplyEmail, RfqAnalysis } from "@/lib/rfq/schema";
import type { CostSheet, CostTemplate, Currency } from "@/lib/quote/types";
import type { QuoteMeta } from "@/lib/quote/report";
import { createInitialSheets } from "./sheets";
import { DEMO_ANALYSIS, DEMO_EMAIL, DEMO_INQUIRY } from "@/lib/rfq/demo";
import { InquiryStep } from "./InquiryStep";
import { SpecStep } from "./SpecStep";
import { EmailStep } from "./EmailStep";
import { CostStep } from "./CostStep";
import { PricingStep } from "./PricingStep";
import { QuoteStep, createInitialMeta } from "./QuoteStep";

const STEPS = ["문의 입력 · AI 분석", "회신 이메일", "원가 계산", "단가 · 승인", "견적서 PDF"] as const;

export type WorkflowState = {
  inquiry: string;
  spec: RfqAnalysis | null;
  /** 화면의 분석 결과가 미리 저장된 예시인지 (실제 AI 분석을 돌리면 false) */
  isDemo: boolean;
  email: ReplyEmail | null;
  /** 이메일이 AI 대신 저장된 예시/템플릿으로 만들어졌는지 */
  emailIsDemo: boolean;
  sheets: CostSheet[] | null;
  /** DB에서 불러온 기준 원가표 목록 */
  templates: CostTemplate[] | null;
  krwPerUsd: number;
  /** 견적서 통화 (spec 5-3) */
  quoteCurrency: Currency;
  approved: boolean;
  /** 최종 금액 승인 시각 (ISO) */
  approvedAt: string | null;
  meta: QuoteMeta | null;
};

const emptyState: WorkflowState = {
  inquiry: "",
  spec: null,
  isDemo: false,
  email: null,
  emailIsDemo: false,
  sheets: null,
  templates: null,
  krwPerUsd: 1400,
  quoteCurrency: "USD",
  approved: false,
  approvedAt: null,
  meta: null,
};

/** 첫 화면: spec 예시 문의와 그 분석 결과를 미리 띄워 둔다 */
const initialState: WorkflowState = {
  ...emptyState,
  inquiry: DEMO_INQUIRY,
  spec: DEMO_ANALYSIS,
  isDemo: true,
  email: DEMO_EMAIL,
  emailIsDemo: true,
};

export function Workflow() {
  const [state, setState] = useState<WorkflowState>(initialState);
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const update = (patch: Partial<WorkflowState>) => setState((s) => ({ ...s, ...patch }));

  const hasSpec = state.spec !== null;
  const reachable = [true, hasSpec, hasSpec, hasSpec, state.approved];

  async function goTo(next: number) {
    if (!reachable[next] || loading) return;
    // 원가 단계에 처음 들어갈 때 DB의 기준 원가표를 읽어 사양에 맞는 원가표를 불러온다 (spec 4-3)
    if (next >= 2 && state.spec && state.sheets === null) {
      setLoading(true);
      setLoadError(null);
      const res = await fetchTemplates();
      setLoading(false);
      const templates = res.ok ? res.data : [];
      if (!res.ok) setLoadError(res.message);
      update({ templates, sheets: createInitialSheets(state.spec, templates) });
    }
    if (next === 4 && state.spec && state.meta === null) {
      update({ meta: createInitialMeta(state.spec) });
    }
    setStep(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <div>
      <nav aria-label="진행 단계" className="mb-8">
        <ol className="flex flex-wrap gap-2">
          {STEPS.map((label, i) => {
            const active = i === step;
            return (
              <li key={label}>
                <button
                  type="button"
                  disabled={!reachable[i]}
                  onClick={() => goTo(i)}
                  aria-current={active ? "step" : undefined}
                  className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                    active
                      ? "border-blue-600 bg-blue-600 text-white"
                      : "border-zinc-300 bg-white hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:hover:bg-zinc-800"
                  }`}
                >
                  <span className="tabular-nums font-semibold">{i + 1}</span>
                  {label}
                </button>
              </li>
            );
          })}
        </ol>
        {loading && <p className="mt-3 text-sm text-zinc-500">저장된 원가표를 불러오는 중…</p>}
        {loadError && (
          <p className="mt-3 text-sm text-red-600">
            원가표를 불러오지 못했습니다: {loadError} — 원가 항목을 직접 입력하거나 페이지를 새로고침하세요.
          </p>
        )}
      </nav>

      {step === 0 && (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <div className="lg:sticky lg:top-6 lg:self-start">
            <InquiryStep
              inquiry={state.inquiry}
              onInquiryChange={(inquiry) => update({ inquiry })}
              onAnalyzed={(spec, isDemo) => {
                // 새 분석 결과가 나오면 이후 단계는 모두 초기화
                setState((s) => ({
                  ...emptyState,
                  krwPerUsd: s.krwPerUsd,
                  quoteCurrency: s.quoteCurrency,
                  inquiry: s.inquiry,
                  spec,
                  isDemo,
                }));
              }}
            />
          </div>
          <div>
            {state.spec ? (
              <SpecStep
                spec={state.spec}
                isDemo={state.isDemo}
                onChange={(spec) => update({ spec, approved: false, approvedAt: null })}
                onNext={() => goTo(1)}
                onSkipEmail={() => goTo(2)}
              />
            ) : (
              <div className="flex min-h-64 items-center justify-center rounded-lg border border-dashed border-zinc-300 p-8 text-center text-sm text-zinc-500 dark:border-zinc-700">
                문의 내용을 입력하고 &lsquo;AI 분석하기&rsquo;를 누르면 분석 결과가 여기에 표시됩니다.
              </div>
            )}
          </div>
        </div>
      )}

      {step === 1 && state.spec && (
        <EmailStep
          inquiry={state.inquiry}
          spec={state.spec}
          email={state.email}
          isDemo={state.emailIsDemo}
          onEmailChange={(email, demo) =>
            update(demo === undefined ? { email } : { email, emailIsDemo: demo })
          }
          onBack={() => goTo(0)}
          onNext={() => goTo(2)}
        />
      )}

      {step === 2 && state.spec && state.sheets && (
        <CostStep
          spec={state.spec}
          sheets={state.sheets}
          templates={state.templates ?? []}
          onSheetsChange={(sheets) => update({ sheets, approved: false, approvedAt: null })}
          onTemplatesChange={(templates) => update({ templates })}
          onBack={() => goTo(1)}
          onNext={() => goTo(3)}
        />
      )}

      {step === 3 && state.spec && state.sheets && (
        <PricingStep
          spec={state.spec}
          sheets={state.sheets}
          krwPerUsd={state.krwPerUsd}
          quoteCurrency={state.quoteCurrency}
          approved={state.approved}
          onSheetsChange={(sheets) => update({ sheets })}
          onRateChange={(krwPerUsd) => update({ krwPerUsd })}
          onQuoteCurrencyChange={(quoteCurrency) =>
            // 직접 입력한 단가는 통화가 달라지므로 초기화
            setState((s) => ({
              ...s,
              quoteCurrency,
              sheets: s.sheets?.map((sh) => ({ ...sh, unitPriceOverride: null })) ?? null,
            }))
          }
          onApprovedChange={(approved) =>
            update({ approved, approvedAt: approved ? new Date().toISOString() : null })
          }
          onBack={() => goTo(2)}
          onNext={() => goTo(4)}
        />
      )}

      {step === 4 && state.spec && state.sheets && state.meta && (
        <QuoteStep
          spec={state.spec}
          sheets={state.sheets}
          templates={state.templates ?? []}
          krwPerUsd={state.krwPerUsd}
          quoteCurrency={state.quoteCurrency}
          approvedAt={state.approvedAt}
          meta={state.meta}
          onMetaChange={(meta) => update({ meta })}
          onBack={() => goTo(3)}
        />
      )}
    </div>
  );
}
