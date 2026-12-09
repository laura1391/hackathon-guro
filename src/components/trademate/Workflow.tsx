"use client";

import { useState } from "react";
import type { ReplyEmail, RfqAnalysis } from "@/lib/rfq/schema";
import type { CostSheet } from "@/lib/quote/types";
import type { QuoteMeta } from "@/lib/quote/pdf";
import { createInitialSheets } from "./sheets";
import { InquiryStep } from "./InquiryStep";
import { SpecStep } from "./SpecStep";
import { EmailStep } from "./EmailStep";
import { CostStep } from "./CostStep";
import { PricingStep } from "./PricingStep";
import { QuoteStep, createInitialMeta } from "./QuoteStep";

const STEPS = [
  "문의 입력",
  "사양 확인",
  "회신 이메일",
  "원가 계산",
  "단가 · 승인",
  "견적서 PDF",
] as const;

export type WorkflowState = {
  inquiry: string;
  spec: RfqAnalysis | null;
  email: ReplyEmail | null;
  sheets: CostSheet[] | null;
  krwPerUsd: number;
  approved: boolean;
  meta: QuoteMeta | null;
};

const initialState: WorkflowState = {
  inquiry: "",
  spec: null,
  email: null,
  sheets: null,
  krwPerUsd: 1400,
  approved: false,
  meta: null,
};

export function Workflow() {
  const [state, setState] = useState<WorkflowState>(initialState);
  const [step, setStep] = useState(0);

  const update = (patch: Partial<WorkflowState>) => setState((s) => ({ ...s, ...patch }));

  /** 각 단계에 들어갈 수 있는지 */
  const hasSpec = state.spec !== null;
  const reachable = [true, hasSpec, hasSpec, hasSpec, hasSpec, state.approved];

  function goTo(next: number) {
    if (!reachable[next]) return;
    // 원가 단계에 처음 들어갈 때 사양에 맞는 원가표를 불러온다
    if (next >= 3 && state.spec && state.sheets === null) {
      update({ sheets: createInitialSheets(state.spec) });
    }
    if (next === 5 && state.spec && state.sheets && state.meta === null) {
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
            const enabled = reachable[i];
            return (
              <li key={label}>
                <button
                  type="button"
                  disabled={!enabled}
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
      </nav>

      {step === 0 && (
        <InquiryStep
          inquiry={state.inquiry}
          onInquiryChange={(inquiry) => update({ inquiry })}
          onAnalyzed={(spec) => {
            // 새 분석 결과가 나오면 이후 단계는 모두 초기화
            setState((s) => ({ ...initialState, krwPerUsd: s.krwPerUsd, inquiry: s.inquiry, spec }));
            setStep(1);
          }}
        />
      )}

      {step === 1 && state.spec && (
        <SpecStep
          spec={state.spec}
          onChange={(spec) => update({ spec, approved: false })}
          onNext={() => goTo(2)}
          onSkipEmail={() => goTo(3)}
        />
      )}

      {step === 2 && state.spec && (
        <EmailStep
          inquiry={state.inquiry}
          spec={state.spec}
          email={state.email}
          onEmailChange={(email) => update({ email })}
          onBack={() => goTo(1)}
          onNext={() => goTo(3)}
        />
      )}

      {step === 3 && state.spec && state.sheets && (
        <CostStep
          spec={state.spec}
          sheets={state.sheets}
          onSheetsChange={(sheets) => update({ sheets, approved: false })}
          onBack={() => goTo(2)}
          onNext={() => goTo(4)}
        />
      )}

      {step === 4 && state.spec && state.sheets && (
        <PricingStep
          spec={state.spec}
          sheets={state.sheets}
          krwPerUsd={state.krwPerUsd}
          approved={state.approved}
          onSheetsChange={(sheets) => update({ sheets })}
          onRateChange={(krwPerUsd) => update({ krwPerUsd })}
          onApprovedChange={(approved) => update({ approved })}
          onBack={() => goTo(3)}
          onNext={() => goTo(5)}
        />
      )}

      {step === 5 && state.spec && state.sheets && state.meta && (
        <QuoteStep
          spec={state.spec}
          sheets={state.sheets}
          krwPerUsd={state.krwPerUsd}
          meta={state.meta}
          onMetaChange={(meta) => update({ meta })}
          onBack={() => goTo(4)}
        />
      )}
    </div>
  );
}
