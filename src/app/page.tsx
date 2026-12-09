import Link from "next/link";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { PageShell } from "@/components/layout/PageShell";
import { formatMoney } from "@/lib/quote/calc";
import { getDashboard, type DashboardData } from "@/lib/quote/quotes";

/** 메인 대시보드 (spec 8-1) */
export default function DashboardPage() {
  return (
    <PageShell
      eyebrow="Dashboard"
      title="해외 견적 현황"
      description="바이어 문의 분석부터 원가 계산, 영문 견적서 PDF까지 — 견적 업무를 한눈에 확인하고 바로 시작하세요."
      actions={
        <Link
          href="/quotes/new"
          className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2.5 text-sm font-semibold text-blue-800 shadow-lg shadow-black/20 transition hover:bg-sky-50"
        >
          <span aria-hidden>＋</span> 신규 견적 작성
        </Link>
      }
    >
      <Suspense fallback={<DashboardSkeleton />}>
        <DashboardContent />
      </Suspense>
    </PageShell>
  );
}

async function DashboardContent() {
  await connection();
  let data: DashboardData;
  try {
    data = await getDashboard();
  } catch (e) {
    console.error(e);
    return (
      <p role="alert" className="rounded-md bg-red-50 p-4 text-sm text-red-700">
        견적 데이터를 불러오지 못했습니다. 데이터베이스 연결(DATABASE_URL)을 확인하세요.
      </p>
    );
  }
  const today = new Date().toISOString().slice(0, 10);
  return (
    <div className="space-y-6">
      {/* 신규 견적 + 핵심 지표 */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,2fr)]">
        <NewQuoteCard />
        <div className="grid grid-cols-2 gap-4">
          <Stat label="전체 견적 작성" value={data.totalQuotes} unit="건" />
          <Stat label="이번 달 견적" value={data.thisMonth} unit="건" sub={monthTotalText(data)} />
          <Stat
            label="견적서 PDF 발행"
            value={data.withPdf}
            unit="건"
            sub={data.totalQuotes ? `발행률 ${Math.round((data.withPdf / data.totalQuotes) * 100)}%` : undefined}
          />
          <Stat label="등록된 원가표" value={data.templateCount} unit="개" href="/cost-tables" sub="제품별 원가표 관리 →" />
        </div>
      </div>

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <RecentQuotes data={data} />
        <div className="space-y-6">
          <MonthlyChart monthly={data.monthly} />
          <CostTablesCard count={data.templateCount} />
        </div>
      </div>

      <Progress data={data} today={today} />
    </div>
  );
}

function monthTotalText(data: DashboardData) {
  if (data.monthTotals.length === 0) return "견적 금액 없음";
  return data.monthTotals.map((t) => formatMoney(t.total, t.currency)).join(" · ");
}

function Panel({ title, description, actions, children }: { title: string; description?: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
          {description && <p className="mt-0.5 text-xs text-slate-500">{description}</p>}
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}

function NewQuoteCard() {
  const steps = ["바이어 문의 입력", "AI 사양 분석", "누락 정보 확인", "원가표 불러오기", "원가 · 단가 계산", "견적서 확인", "PDF 다운로드"];
  return (
    <section className="relative overflow-hidden rounded-xl bg-gradient-to-br from-blue-700 via-blue-800 to-[#081633] p-6 text-white shadow-lg">
      <div aria-hidden className="absolute -right-16 -top-16 h-56 w-56 rounded-full border border-white/10" />
      <div aria-hidden className="absolute -right-6 -top-6 h-36 w-36 rounded-full border border-white/10" />
      <p className="text-xs font-semibold uppercase tracking-wider text-sky-300">New Quotation</p>
      <h2 className="mt-1 text-xl font-bold">신규 견적 작성</h2>
      <p className="mt-1 text-sm text-slate-300">바이어 이메일이나 RFQ를 붙여넣으면 7단계로 견적서까지 완성합니다.</p>
      <ol className="mt-4 grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs text-slate-200">
        {steps.map((s, i) => (
          <li key={s} className="flex items-center gap-2">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/15 text-[10px] font-semibold">{i + 1}</span>
            {s}
          </li>
        ))}
      </ol>
      <Link
        href="/quotes/new"
        className="mt-5 inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-blue-800 transition hover:bg-sky-50"
      >
        견적 시작하기 →
      </Link>
    </section>
  );
}

function Stat({ label, value, unit, sub, href }: { label: string; value: number; unit: string; sub?: string; href?: string }) {
  const body = (
    <>
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className="mt-2 text-3xl font-bold tracking-tight text-slate-900 tabular-nums">
        {value.toLocaleString()}
        <span className="ml-1 text-sm font-medium text-slate-500">{unit}</span>
      </p>
      {sub && <p className="mt-1 truncate text-xs text-slate-500">{sub}</p>}
    </>
  );
  const cls = "rounded-xl border border-slate-200 bg-white p-5 shadow-sm";
  return href ? (
    <Link href={href} className={`${cls} transition hover:border-blue-300 hover:shadow`}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

const dateFmt = new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" });

function RecentQuotes({ data }: { data: DashboardData }) {
  return (
    <Panel
      title="최근 견적"
      description="최근에 저장한 견적 6건"
      actions={
        <Link href="/quotes" className="text-xs font-medium text-blue-700 hover:underline">
          전체 견적 이력 →
        </Link>
      }
    >
      {data.recent.length === 0 ? (
        <EmptyState />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[36rem] text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-left text-xs text-slate-500">
                <th className="py-2 pr-3 font-medium">견적번호</th>
                <th className="py-2 pr-3 font-medium">바이어</th>
                <th className="py-2 pr-3 font-medium">제품</th>
                <th className="py-2 pr-3 text-right font-medium">견적 금액</th>
                <th className="py-2 text-right font-medium">작성일</th>
              </tr>
            </thead>
            <tbody>
              {data.recent.map((q) => (
                <tr key={q.id} className="border-b border-slate-100 last:border-0">
                  <td className="py-2.5 pr-3">
                    <Link href={`/quotes?open=${q.id}`} className="font-medium text-blue-800 hover:underline">
                      {q.quoteNo}
                    </Link>
                  </td>
                  <td className="py-2.5 pr-3">{q.buyerCompany || "-"}</td>
                  <td className="max-w-[14rem] truncate py-2.5 pr-3 text-slate-600" title={q.productSummary}>
                    {q.productSummary}
                  </td>
                  <td className="py-2.5 pr-3 text-right font-medium tabular-nums">{formatMoney(q.total, q.currency)}</td>
                  <td className="py-2.5 text-right text-xs text-slate-500 tabular-nums">{dateFmt.format(new Date(q.createdAt))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

function EmptyState() {
  return (
    <div className="rounded-lg border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
      아직 저장된 견적이 없습니다.{" "}
      <Link href="/quotes/new" className="font-medium text-blue-700 underline">
        첫 견적을 작성
      </Link>
      해 보세요.
    </div>
  );
}

/** 월별 견적 작성 건수 — 단일 계열 막대 (마우스를 올리면 건수 표시, 화면낭독기용 표 포함) */
function MonthlyChart({ monthly }: { monthly: DashboardData["monthly"] }) {
  const max = Math.max(1, ...monthly.map((m) => m.count));
  const peak = monthly.reduce((a, b) => (b.count > a.count ? b : a), monthly[0]);
  return (
    <Panel title="월별 견적 작성 건수" description="최근 6개월">
      <div className="flex h-36 items-end gap-3 border-b border-slate-200" aria-hidden>
        {monthly.map((m) => (
          <div key={m.month} className="group relative flex h-full flex-1 flex-col justify-end">
            <span className="pointer-events-none absolute -top-1 left-1/2 z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded bg-slate-900 px-2 py-1 text-[11px] text-white opacity-0 shadow transition group-hover:opacity-100">
              {m.month} · {m.count}건
            </span>
            {m === peak && m.count > 0 && (
              <span className="mb-1 text-center text-[11px] font-medium text-slate-600 tabular-nums group-hover:invisible">{m.count}</span>
            )}
            <div
              className="min-h-[2px] rounded-t bg-blue-600 transition-colors group-hover:bg-blue-500"
              style={{ height: `${(m.count / max) * 100}%` }}
            />
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex gap-3" aria-hidden>
        {monthly.map((m) => (
          <span key={m.month} className="flex-1 text-center text-[11px] text-slate-500">
            {m.month}
          </span>
        ))}
      </div>
      <table className="sr-only">
        <caption>월별 견적 작성 건수</caption>
        <tbody>
          {monthly.map((m) => (
            <tr key={m.month}>
              <th scope="row">{m.month}</th>
              <td>{m.count}건</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Panel>
  );
}

function CostTablesCard({ count }: { count: number }) {
  return (
    <Panel title="제품별 원가표 관리" description={`기준 원가표 ${count}개 등록됨`}>
      <div className="grid gap-2 text-sm">
        <Link href="/cost-tables" className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 hover:border-blue-300 hover:bg-blue-50">
          원가표 목록 · 수정 · 복사 <span aria-hidden>→</span>
        </Link>
        <Link href="/cost-tables" className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 hover:border-blue-300 hover:bg-blue-50">
          신규 제품 등록 · Excel 업로드 <span aria-hidden>→</span>
        </Link>
      </div>
    </Panel>
  );
}

/** 최근 견적 진행 현황: 견적 저장 → 금액 승인 → PDF 발행, 유효기간 */
function Progress({ data, today }: { data: DashboardData; today: string }) {
  return (
    <Panel title="최근 견적 진행 현황" description="견적 저장 → 최종 금액 승인 → 견적서 PDF 발행 · 유효기간">
      {data.recent.length === 0 ? (
        <EmptyState />
      ) : (
        <ul className="divide-y divide-slate-100">
          {data.recent.map((q) => {
            const stages = [
              { label: "견적 저장", done: true },
              { label: "금액 승인", done: q.approvedAt !== null },
              { label: "PDF 발행", done: q.hasPdf },
            ];
            const doneCount = stages.filter((s) => s.done).length;
            const expired = q.validUntil !== null && q.validUntil < today;
            const daysLeft = q.validUntil ? Math.round((Date.parse(q.validUntil) - Date.parse(today)) / 86_400_000) : null;
            return (
              <li key={q.id} className="grid grid-cols-1 gap-3 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)_auto] sm:items-center">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-900">{q.buyerCompany || "바이어 미상"}</p>
                  <p className="truncate text-xs text-slate-500">
                    {q.quoteNo} · {q.productSummary}
                  </p>
                </div>
                <ol className="flex items-center gap-1" aria-label={`진행 ${doneCount}/3단계`}>
                  {stages.map((s, i) => (
                    <li key={s.label} className="flex flex-1 items-center gap-1">
                      <span
                        className={`flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                          s.done ? "bg-emerald-100 text-emerald-800" : "bg-orange-100 text-orange-800"
                        }`}
                      >
                        {s.done ? "✓" : "…"} {s.label}
                      </span>
                      {i < stages.length - 1 && <span aria-hidden className={`h-px flex-1 ${s.done ? "bg-emerald-300" : "bg-slate-200"}`} />}
                    </li>
                  ))}
                </ol>
                <span
                  className={`justify-self-start whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold sm:justify-self-end ${
                    expired ? "bg-slate-200 text-slate-600" : daysLeft !== null && daysLeft <= 7 ? "bg-orange-100 text-orange-800" : "bg-blue-50 text-blue-800"
                  }`}
                >
                  {q.validUntil === null ? "유효기간 미정" : expired ? "유효기간 만료" : `유효 D-${daysLeft}`}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="대시보드 불러오는 중">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,2fr)]">
        <NewQuoteCard />
        <div className="grid grid-cols-2 gap-4">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-xl bg-white/70" />
          ))}
        </div>
      </div>
      <div className="h-72 animate-pulse rounded-xl bg-white/70" />
    </div>
  );
}
