"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { fetchTemplates } from "@/app/cost-tables/actions";
import { fetchQuote, storeQuote } from "@/app/quotes/actions";
import { loadCompany } from "@/lib/quote/company";
import type { QuoteSnapshot } from "@/lib/quote/history";
import { defaultEmailType, listOpenItems, type EmailType, type ReplyEmail, type RfqAnalysis } from "@/lib/rfq/schema";
import type { CostSheet, CostTemplate, Currency } from "@/lib/quote/types";
import { buildQuoteSummary, type QuoteMeta } from "@/lib/quote/report";
import { createInitialSheets } from "./sheets";
import { DEMO_ANALYSIS, DEMO_EMAIL, DEMO_INQUIRY } from "@/lib/rfq/demo";
import type { InquiryPdf } from "@/lib/rfq/files";
import { InquiryStep } from "./InquiryStep";
import { ChecklistStep, SpecStep } from "./SpecStep";
import { EmailStep } from "./EmailStep";
import { CostStep } from "./CostStep";
import { PricingStep } from "./PricingStep";
import { QuoteStep, createInitialMeta, renewMeta } from "./QuoteStep";
import { STEP_ICONS } from "./StepIcons";

/** 신규 견적 작성 7단계 (spec 8-2) */
const STEPS = [
  { short: "문의 입력", title: "바이어 문의 입력", desc: "바이어 이메일이나 RFQ를 붙여넣거나 파일을 올리고 AI 분석을 실행합니다." },
  { short: "AI 사양 분석", title: "AI 제품 사양 분석 결과 확인", desc: "AI가 추출한 제품 사양과 거래 조건을 확인하고 필요하면 직접 수정합니다." },
  { short: "누락 정보 확인", title: "견적 누락 정보 확인", desc: "견적에 필요한 정보가 모두 있는지 확인하고, 없으면 영문 추가 문의 이메일을 만듭니다." },
  { short: "원가표 불러오기", title: "제품별 원가표 불러오기", desc: "제품 · 사양에 맞는 기준 원가표(BOM)를 불러오고 주문 수량을 확인합니다." },
  { short: "원가 · 단가 계산", title: "원가 수정 및 자동 계산", desc: "원가 항목을 수정하면 총원가 · 견적 단가 · 마진이 자동으로 계산됩니다. 최종 금액을 검토하고 승인하세요." },
  { short: "견적서 확인", title: "영문 견적서 내용 확인", desc: "회사 정보 · 로고와 견적 조건을 입력하고 고객에게 보낼 견적서를 미리 확인합니다." },
  { short: "PDF 다운로드", title: "PDF 생성 및 다운로드", desc: "고객 발송용 견적서와 사내 관리용 원가 계산서를 PDF로 만들어 다운로드합니다." },
] as const;

export type WorkflowState = {
  inquiry: string;
  /** 문의와 함께 올린 RFQ PDF */
  pdfs: InquiryPdf[];
  spec: RfqAnalysis | null;
  /** 화면의 분석 결과가 미리 저장된 예시인지 (실제 AI 분석을 돌리면 false) */
  isDemo: boolean;
  email: ReplyEmail | null;
  /** 이메일이 AI 대신 저장된 예시/템플릿으로 만들어졌는지 */
  emailIsDemo: boolean;
  /** 고른 이메일 종류 (null이면 확인 필요 항목 유무로 자동 선택) */
  emailType: EmailType | null;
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
  /** 견적 이력에 저장된 경우 그 id (spec 7) */
  quoteId: string | null;
  savedAt: string | null;
  /** 기존 견적을 복사해 만든 견적이면 원본 id */
  copiedFromId: string | null;
  /** 불러온 과거 견적이 쓴 기준 원가표 (저장 당시 상태) */
  pastTemplates: CostTemplate[];
};

const emptyState: WorkflowState = {
  inquiry: "",
  pdfs: [],
  spec: null,
  isDemo: false,
  email: null,
  emailIsDemo: false,
  emailType: null,
  sheets: null,
  templates: null,
  krwPerUsd: 1400,
  quoteCurrency: "USD",
  approved: false,
  approvedAt: null,
  meta: null,
  quoteId: null,
  savedAt: null,
  copiedFromId: null,
  pastTemplates: [],
};

/** 시트마다 실제로 쓴 기준 원가표 — 당시 버전(수정일 일치)을 우선 */
function resolveTemplatesUsed(sheets: CostSheet[], pool: CostTemplate[]): CostTemplate[] {
  const used: CostTemplate[] = [];
  for (const sheet of sheets) {
    if (!sheet.templateId) continue;
    const t =
      pool.find((x) => x.id === sheet.templateId && x.updatedAt === sheet.templateUpdatedAt) ??
      pool.find((x) => x.id === sheet.templateId);
    if (t && !used.includes(t)) used.push(t);
  }
  return used;
}

/** 견적 이력 페이지에서 '불러오기 / 복사'로 넘어온 경우 (?quote=id&mode=open|copy) */
function QuoteParamLoader({ onLoad }: { onLoad: (id: string, mode: "open" | "copy") => void }) {
  const params = useSearchParams();
  const id = params.get("quote");
  const mode = params.get("mode") === "copy" ? "copy" : "open";
  const handled = useRef<string | null>(null);
  useEffect(() => {
    if (id && handled.current !== `${id}:${mode}`) {
      handled.current = `${id}:${mode}`;
      onLoad(id, mode);
    }
  }, [id, mode, onLoad]);
  return null;
}

/** STEP 1 오른쪽 안내: AI가 추출하는 항목과 원칙 */
function AnalysisGuide({ hasSpec, isDemo, onShowResult }: { hasSpec: boolean; isDemo: boolean; onShowResult: () => void }) {
  const items = ["제품명 · 종류", "용량", "수량", "1차 · 2차 전압", "주파수", "상", "권선 재질", "냉각 방식", "연결 방식", "Loop / Radial", "인코텀즈", "결제 조건", "납기"];
  return (
    <aside className="space-y-4">
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="text-sm font-semibold text-slate-900">AI가 분석하는 항목</h3>
        <ul className="mt-3 flex flex-wrap gap-1.5">
          {items.map((i) => (
            <li key={i} className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-800">
              {i}
            </li>
          ))}
        </ul>
        <ul className="mt-4 space-y-1.5 text-xs leading-relaxed text-slate-600">
          <li>• 문의에 없는 정보는 임의로 만들지 않고 &lsquo;정보 없음&rsquo;으로 표시합니다.</li>
          <li>• 모호하거나 서로 충돌하는 사양은 &lsquo;확인 필요&rsquo;로 표시합니다.</li>
          <li>• 분석 결과는 다음 단계에서 직접 수정할 수 있습니다.</li>
        </ul>
      </div>
      {hasSpec && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
          <p className="text-sm font-medium text-emerald-900">
            {isDemo ? "샘플 문의의 분석 결과(데모)가 준비되어 있습니다." : "분석 결과가 준비되어 있습니다."}
          </p>
          <button type="button" onClick={onShowResult} className="mt-2 text-sm font-semibold text-emerald-800 underline">
            분석 결과 확인 →
          </button>
        </div>
      )}
    </aside>
  );
}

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
  const [banner, setBanner] = useState<string | null>(null);
  const router = useRouter();

  const update = (patch: Partial<WorkflowState>) => setState((s) => ({ ...s, ...patch }));

  const hasSpec = state.spec !== null;
  const reachable = [true, hasSpec, hasSpec, hasSpec, hasSpec, state.approved, state.approved];
  const done = [
    hasSpec,
    hasSpec && step > 1,
    hasSpec && listOpenItems(state.spec!).length === 0,
    state.sheets !== null && step > 3,
    state.approved,
    state.approved && step > 5,
    state.savedAt !== null,
  ];

  async function goTo(next: number) {
    if (!reachable[next] || loading) return;
    // 원가표 단계에 처음 들어갈 때 DB의 기준 원가표를 읽어 사양에 맞는 원가표를 불러온다 (spec 4-3)
    if (next >= 3 && state.spec && state.sheets === null) {
      setLoading(true);
      setLoadError(null);
      const res = await fetchTemplates();
      setLoading(false);
      const templates = res.ok ? res.data : [];
      if (!res.ok) setLoadError(res.message);
      update({ templates, sheets: createInitialSheets(state.spec, templates) });
    }
    if (next >= 5 && state.spec && state.meta === null) {
      update({ meta: createInitialMeta(state.spec, loadCompany()) });
    }
    setStep(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const templatesUsed = state.sheets
    ? resolveTemplatesUsed(state.sheets, [...state.pastTemplates, ...(state.templates ?? [])])
    : [];

  /** 과거 견적 불러오기(당시 원가·환율 그대로) 또는 복사(새 견적번호, 승인 전 상태) */
  const loadQuote = useCallback(
    async (id: string, mode: "open" | "copy") => {
      setLoading(true);
      setLoadError(null);
      const [quote, templates] = await Promise.all([fetchQuote(id), fetchTemplates()]);
      setLoading(false);
      router.replace("/quotes/new", { scroll: false });
      if (!quote.ok) {
        setLoadError(quote.message);
        return;
      }
      const snap = quote.data.snapshot;
      setState({
        ...emptyState,
        inquiry: snap.inquiry,
        spec: snap.spec,
        sheets: snap.sheets,
        templates: templates.ok ? templates.data : [],
        pastTemplates: snap.templatesUsed,
        krwPerUsd: snap.krwPerUsd,
        quoteCurrency: snap.quoteCurrency,
        ...(mode === "open"
          ? {
              approved: snap.approvedAt !== null,
              approvedAt: snap.approvedAt,
              meta: snap.meta,
              quoteId: quote.data.id,
              savedAt: quote.data.updatedAt,
              copiedFromId: quote.data.copiedFromId,
            }
          : { meta: renewMeta(snap.meta), copiedFromId: quote.data.id }),
      });
      setBanner(
        mode === "open"
          ? `과거 견적 ${snap.meta.quoteNo}을(를) 불러왔습니다. 저장 당시의 원가 · 환율 · 단가가 그대로 표시됩니다.`
          : `견적 ${snap.meta.quoteNo}을(를) 복사했습니다. 원가를 확인하고 다시 승인하세요. (원가표 최신 값은 '다시 불러오기')`,
      );
      setStep(mode === "open" ? 4 : 3);
    },
    [router],
  );

  /** 견적 이력에 저장 (spec 7) — 같은 번호가 있으면 덮어쓸지 확인 */
  async function saveQuoteToHistory(customerPdfBase64: string | null): Promise<{ ok: boolean; message: string }> {
    if (!state.spec || !state.sheets || !state.meta) return { ok: false, message: "저장할 견적이 없습니다." };
    const snapshot: QuoteSnapshot = {
      version: 1,
      inquiry: state.inquiry,
      spec: state.spec,
      sheets: state.sheets,
      templatesUsed,
      meta: state.meta,
      krwPerUsd: state.krwPerUsd,
      quoteCurrency: state.quoteCurrency,
      approvedAt: state.approvedAt,
    };
    let res = await storeQuote(snapshot, customerPdfBase64, { overwrite: false, copiedFromId: state.copiedFromId });
    if (!res.ok && res.conflict) {
      if (!confirm(`${res.message}\n저장된 견적을 지금 내용으로 덮어쓸까요?`)) {
        return { ok: false, message: "저장하지 않았습니다. 새 견적으로 남기려면 견적 번호를 바꾼 뒤 저장하세요." };
      }
      res = await storeQuote(snapshot, customerPdfBase64, { overwrite: true, copiedFromId: state.copiedFromId });
    }
    if (!res.ok) return { ok: false, message: res.message };
    update({ quoteId: res.data.id, savedAt: res.data.updatedAt });
    return { ok: true, message: `견적 이력에 저장했습니다 (${res.data.quoteNo}).` };
  }

  return (
    <div>
      <Suspense fallback={null}>
        <QuoteParamLoader onLoad={loadQuote} />
      </Suspense>
      {banner && (
        <div className="mb-4 flex items-start justify-between gap-2 rounded-md border border-blue-200 bg-blue-50 px-4 py-2 text-sm text-blue-900 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-200">
          <span>{banner}</span>
          <button type="button" className="text-xs underline" onClick={() => setBanner(null)}>
            닫기
          </button>
        </div>
      )}
      {/* 진행 단계 (7단계) */}
      <nav aria-label="진행 단계" className="-mx-1 mb-6 overflow-x-auto px-1 pb-1">
        <ol className="flex min-w-max gap-1 rounded-xl border border-slate-200 bg-white p-1.5 shadow-sm lg:min-w-0">
          {STEPS.map((s, i) => {
            const active = i === step;
            const complete = done[i] && !active;
            const Icon = STEP_ICONS[i];
            return (
              <li key={s.short} className="flex-1">
                <button
                  type="button"
                  disabled={!reachable[i]}
                  onClick={() => goTo(i)}
                  aria-current={active ? "step" : undefined}
                  className={`flex w-full flex-col items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                    active ? "bg-blue-600 text-white shadow" : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  <span
                    className={`flex h-8 w-8 items-center justify-center rounded-lg bg-white ${
                      active ? "shadow-sm" : "ring-1 ring-slate-200"
                    }`}
                  >
                    <Icon />
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                        active ? "bg-white text-blue-700" : complete ? "bg-emerald-500 text-white" : "bg-slate-200 text-slate-600"
                      }`}
                    >
                      {complete ? "✓" : i + 1}
                    </span>
                    <span className="whitespace-nowrap">{s.short}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
        {loading && <p className="mt-3 text-sm text-slate-500">저장된 원가표를 불러오는 중…</p>}
        {loadError && (
          <p className="mt-3 text-sm text-red-600">
            원가표를 불러오지 못했습니다: {loadError} — 원가 항목을 직접 입력하거나 페이지를 새로고침하세요.
          </p>
        )}
      </nav>

      <header className="mb-5">
        <p className="text-xs font-semibold uppercase tracking-wider text-blue-600">
          Step {step + 1} / {STEPS.length}
        </p>
        <h2 className="mt-0.5 text-lg font-bold text-slate-900">{STEPS[step].title}</h2>
        <p className="mt-1 text-sm text-slate-500">{STEPS[step].desc}</p>
      </header>

      {/* STEP 1. 바이어 문의 입력 */}
      {step === 0 && (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <InquiryStep
            inquiry={state.inquiry}
            pdfs={state.pdfs}
            onInquiryChange={(inquiry) => update({ inquiry })}
            onPdfsChange={(pdfs) => update({ pdfs })}
            onAnalyzed={(spec, isDemo) => {
              // 새 분석 결과가 나오면 이후 단계는 모두 초기화하고 분석 결과 확인으로 이동
              setState((s) => ({
                ...emptyState,
                krwPerUsd: s.krwPerUsd,
                quoteCurrency: s.quoteCurrency,
                inquiry: s.inquiry,
                pdfs: s.pdfs,
                spec,
                isDemo,
              }));
              setStep(1);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          />
          <AnalysisGuide hasSpec={hasSpec} isDemo={state.isDemo} onShowResult={() => goTo(1)} />
        </div>
      )}

      {/* STEP 2. AI 제품 사양 분석 결과 확인 */}
      {step === 1 && state.spec && (
        <SpecStep
          spec={state.spec}
          isDemo={state.isDemo}
          onChange={(spec) => update({ spec, approved: false, approvedAt: null })}
          onBack={() => goTo(0)}
          onNext={() => goTo(2)}
        />
      )}

      {/* STEP 3. 견적 누락 정보 확인 + 영문 회신 / 추가 문의 이메일 */}
      {step === 2 && state.spec && (
        <div className="space-y-6">
          <ChecklistStep spec={state.spec} onChange={(spec) => update({ spec, approved: false, approvedAt: null })} />
          <EmailStep
            inquiry={
              state.pdfs.length
                ? `${state.inquiry}\n\n[첨부 PDF: ${state.pdfs.map((p) => p.name).join(", ")} — 사양은 분석 결과에 반영됨]`.trim()
                : state.inquiry
            }
            spec={state.spec}
            email={state.email}
            isDemo={state.emailIsDemo}
            emailType={state.emailType ?? defaultEmailType(state.spec)}
            quote={
              state.approved && state.sheets && state.meta
                ? buildQuoteSummary(
                    { spec: state.spec, sheets: state.sheets, krwPerUsd: state.krwPerUsd, quoteCurrency: state.quoteCurrency },
                    state.meta,
                  )
                : null
            }
            onEmailTypeChange={(emailType) => update({ emailType })}
            onEmailChange={(email, demo) => update(demo === undefined ? { email } : { email, emailIsDemo: demo })}
            onBack={() => goTo(1)}
            onNext={() => goTo(3)}
          />
        </div>
      )}

      {/* STEP 4. 제품별 원가표 불러오기 */}
      {step === 3 && state.spec && state.sheets && (
        <CostStep
          view="load"
          spec={state.spec}
          sheets={state.sheets}
          templates={state.templates ?? []}
          onSheetsChange={(sheets) => update({ sheets, approved: false, approvedAt: null })}
          onTemplatesChange={(templates) => update({ templates })}
          onBack={() => goTo(2)}
          onNext={() => goTo(4)}
        />
      )}

      {/* STEP 5. 원가 수정 및 자동 계산 (단가 · 마진 산출 · 최종 금액 승인) */}
      {step === 4 && state.spec && state.sheets && (
        <div className="space-y-6">
          {state.approved ? (
            <p className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
              ✓ 최종 금액이 승인되어 원가 항목이 잠겨 있습니다. 수정하려면 아래 &lsquo;승인 취소&rsquo;를 누르세요.
            </p>
          ) : (
            <CostStep
              view="edit"
              spec={state.spec}
              sheets={state.sheets}
              templates={state.templates ?? []}
              onSheetsChange={(sheets) => update({ sheets, approved: false, approvedAt: null })}
              onTemplatesChange={(templates) => update({ templates })}
            />
          )}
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
              setState((s) => ({
                ...s,
                approved,
                approvedAt: approved ? new Date().toISOString() : null,
                // 승인 시점에 견적번호를 정해 두어 이메일과 PDF가 같은 번호를 쓰게 한다
                meta: approved && s.spec ? (s.meta ?? createInitialMeta(s.spec, loadCompany())) : s.meta,
              }))
            }
            onBack={() => goTo(3)}
            onNext={() => goTo(5)}
          />
        </div>
      )}

      {/* STEP 6 · 7. 영문 견적서 내용 확인 / PDF 생성 및 다운로드 */}
      {(step === 5 || step === 6) && state.spec && state.sheets && state.meta && (
        <QuoteStep
          view={step === 5 ? "review" : "pdf"}
          spec={state.spec}
          sheets={state.sheets}
          templatesUsed={templatesUsed}
          krwPerUsd={state.krwPerUsd}
          quoteCurrency={state.quoteCurrency}
          approvedAt={state.approvedAt}
          meta={state.meta}
          savedAt={state.savedAt}
          onMetaChange={(meta) => update({ meta })}
          onSaveQuote={saveQuoteToHistory}
          onWriteEmail={() => {
            update({ emailType: "quote_attached" });
            goTo(2);
          }}
          onBack={() => goTo(step - 1)}
          onNext={() => goTo(6)}
        />
      )}
    </div>
  );
}
