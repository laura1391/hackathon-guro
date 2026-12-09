"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { fetchTemplates } from "@/app/cost-tables/actions";
import { fetchCountries, fetchQuote, fetchQuotePdf, fetchQuotes, moveQuoteToCountry, removeQuote } from "@/app/quotes/actions";
import { flagOf, folderOf, matchCountry, UNASSIGNED, type QuoteCountry } from "@/lib/quote/countries";
import { formatKrw, formatMoney } from "@/lib/quote/calc";
import { compareWithCurrent, type ProductComparison } from "@/lib/quote/compare";
import { describeChange } from "@/lib/quote/diff";
import type { QuoteListItem, QuoteRecord } from "@/lib/quote/history";
import { describeScope } from "@/lib/quote/incoterms";
import { saveBlob } from "@/lib/quote/pdf-fonts";
import { buildInternalReport, calcAll, quoteFileName } from "@/lib/quote/report";
import { PRICING_METHODS, type CostTemplate } from "@/lib/quote/types";
import { CostLinesTable } from "@/components/costs/CostLinesTable";
import { ALL, CountryFolders } from "./CountryFolders";
import { ChangeList, formatDateTime } from "@/components/costs/TemplateManager";
import { Badge, Button, buttonClass, Card, ErrorMessage, inputClass, Modal, NumberInput } from "@/components/ui";

const pct = (n: number) => `${n.toFixed(1)}%`;
const signed = (n: number, fmt: (x: number) => string) => (n > 0 ? `+${fmt(n)}` : n < 0 ? `−${fmt(-n)}` : fmt(0));

/** 저장된 고객용 PDF 다운로드. 실패하면 오류 메시지를 돌려준다 */
async function downloadStoredPdf(id: string): Promise<string | null> {
  const res = await fetchQuotePdf(id);
  if (!res.ok) return res.message;
  const bytes = Uint8Array.from(atob(res.data.data), (c) => c.charCodeAt(0));
  saveBlob(new Blob([bytes], { type: "application/pdf" }), res.data.fileName);
  return null;
}

/** 대시보드에서 넘어온 경우 (?open=id) 해당 견적 상세를 바로 연다 */
function OpenParam({ onOpen }: { onOpen: (id: string) => void }) {
  const params = useSearchParams();
  const id = params.get("open");
  const router = useRouter();
  useEffect(() => {
    if (id) {
      onOpen(id);
      router.replace("/quotes", { scroll: false });
    }
  }, [id, onOpen, router]);
  return null;
}

export function QuoteHistory() {
  const [quotes, setQuotes] = useState<QuoteListItem[] | null>(null);
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [downloading, setDownloading] = useState<string | null>(null);
  const [countries, setCountries] = useState<QuoteCountry[]>([]);
  /** 선택한 나라 폴더 (ALL = 전체, UNASSIGNED = 미분류) */
  const [folder, setFolder] = useState<string>(ALL);

  const reload = useCallback(async (q?: string) => {
    const [res, cs] = await Promise.all([fetchQuotes(q), fetchCountries()]);
    if (cs.ok) setCountries(cs.data);
    if (res.ok) {
      setQuotes(res.data);
      setError(cs.ok ? null : cs.message);
    } else setError(res.message);
  }, []);

  /** 폴더별 견적 수와 지금 폴더에 보일 견적 */
  const { counts, visible } = useMemo(() => {
    const counts: Record<string, number> = { [ALL]: quotes?.length ?? 0 };
    const byQuote = new Map<string, string>();
    for (const q of quotes ?? []) {
      const f = folderOf(q, countries);
      byQuote.set(q.id, f);
      counts[f] = (counts[f] ?? 0) + 1;
    }
    const visible = folder === ALL ? quotes : quotes?.filter((q) => byQuote.get(q.id) === folder);
    return { counts, visible };
  }, [quotes, countries, folder]);
  const folderName =
    folder === ALL ? null : folder === UNASSIGNED ? "미분류" : (countries.find((c) => c.id === folder)?.name ?? null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 첫 화면 진입 시 목록 불러오기
    void reload();
  }, [reload]);

  return (
    <div className="space-y-6">
      <Card
        title={folderName ? `저장된 견적 · ${folderName}` : "저장된 견적"}
        description="견적서 PDF를 다운로드하거나 '이력에 저장'하면 여기에 남습니다. 저장 당시의 원가 · 환율 · 단가가 그대로 보존됩니다. 바이어 국가에 따라 나라별 폴더로 자동 분류됩니다."
        actions={
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void reload(query);
            }}
          >
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="견적번호 · 바이어 · 제품 검색"
              className={`${inputClass} w-56`}
            />
            <Button size="sm" type="submit" className="whitespace-nowrap">
              검색
            </Button>
          </form>
        }
      >
        {error && <ErrorMessage>{error}</ErrorMessage>}
        {quotes !== null && (
          <div className="mb-5">
            <CountryFolders
              countries={countries}
              counts={counts}
              selected={folder}
              onSelect={setFolder}
              onChanged={(c) => {
                setFolder(c?.id ?? ALL);
                void reload(query);
              }}
            />
          </div>
        )}
        {quotes === null && !error && <p className="text-sm text-zinc-500">불러오는 중…</p>}
        {quotes?.length === 0 && (
          <p className="text-sm text-zinc-500">
            저장된 견적이 없습니다.{" "}
            <Link href="/quotes/new" className="text-blue-600 underline">
              신규 견적 작성
            </Link>
            에서 견적서를 만들어 보세요.
          </p>
        )}
        {quotes && quotes.length > 0 && visible?.length === 0 && (
          <p className="text-sm text-zinc-500">{folderName ? `'${folderName}' 폴더에 견적이 없습니다.` : "견적이 없습니다."}</p>
        )}
        {visible && visible.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[60rem] text-sm">
              <thead>
                <tr className="border-b border-zinc-200 text-left text-xs text-zinc-500">
                  <th className="py-2 pr-3 font-medium">견적번호</th>
                  <th className="py-2 pr-3 font-medium">바이어명</th>
                  <th className="py-2 pr-3 font-medium">제품명</th>
                  <th className="py-2 pr-3 text-right font-medium">수량</th>
                  <th className="py-2 pr-3 text-right font-medium">견적 금액</th>
                  <th className="py-2 pr-3 text-right font-medium">마진율</th>
                  <th className="py-2 pr-3 font-medium">작성일</th>
                  <th className="py-2 pr-3 text-center font-medium">PDF</th>
                  <th className="py-2" />
                </tr>
              </thead>
              <tbody>
                {visible.map((q) => (
                  <tr key={q.id} className="border-b border-zinc-100 hover:bg-slate-50">
                    <td className="py-2.5 pr-3 font-medium">
                      <button type="button" className="text-blue-700 hover:underline" onClick={() => setOpenId(q.id)}>
                        {q.quoteNo}
                      </button>
                      {q.copiedFromId && <span className="ml-1 text-xs text-zinc-400">(복사본)</span>}
                    </td>
                    <td className="py-2.5 pr-3">
                      {q.buyerCompany || "-"}
                      <CountryLabel quote={q} countries={countries} />
                    </td>
                    <td className="py-2.5 pr-3">
                      {q.productSummary}
                      <span className="block text-xs text-zinc-500">
                        {q.incoterms || "-"} · ₩{q.krwPerUsd.toLocaleString()}/$
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 text-right tabular-nums">{q.totalQuantity.toLocaleString()}</td>
                    <td className="py-2.5 pr-3 text-right font-medium tabular-nums">{formatMoney(q.total, q.currency)}</td>
                    <td className="py-2.5 pr-3 text-right tabular-nums">{pct(q.marginPct)}</td>
                    <td className="py-2.5 pr-3 text-xs text-zinc-500">{formatDateTime(q.createdAt)}</td>
                    <td className="py-2.5 pr-3 text-center">
                      {q.hasPdf ? (
                        <Button
                          size="sm"
                          title="저장된 고객 발송용 견적서 PDF 다운로드"
                          disabled={downloading === q.id}
                          onClick={async () => {
                            setDownloading(q.id);
                            const msg = await downloadStoredPdf(q.id);
                            setDownloading(null);
                            if (msg) setError(msg);
                          }}
                        >
                          {downloading === q.id ? "…" : "⬇ PDF"}
                        </Button>
                      ) : (
                        <span className="text-xs text-zinc-400" title="PDF 없이 저장된 견적">
                          —
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 text-right">
                      <Button size="sm" onClick={() => setOpenId(q.id)}>
                        상세 · 비교
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Suspense fallback={null}>
        <OpenParam onOpen={setOpenId} />
      </Suspense>

      {openId && (
        <QuoteDetail
          id={openId}
          countries={countries}
          onMoved={() => void reload(query)}
          onClose={() => setOpenId(null)}
          onDeleted={() => {
            setOpenId(null);
            void reload(query);
          }}
        />
      )}
    </div>
  );
}

function QuoteDetail({
  id,
  countries,
  onMoved,
  onClose,
  onDeleted,
}: {
  id: string;
  countries: QuoteCountry[];
  onMoved: () => void;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const [quote, setQuote] = useState<QuoteRecord | null>(null);
  const [templates, setTemplates] = useState<CostTemplate[] | null>(null);
  const [rateNow, setRateNow] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    void Promise.all([fetchQuote(id), fetchTemplates()]).then(([q, t]) => {
      if (!alive) return;
      if (!q.ok) return setError(q.message);
      setQuote(q.data);
      setTemplates(t.ok ? t.data : []);
      if (!t.ok) setError(`현재 원가표를 불러오지 못해 비교할 수 없습니다: ${t.message}`);
    });
    return () => {
      alive = false;
    };
  }, [id]);

  if (!quote) {
    return (
      <Modal title="견적 상세" onClose={onClose} wide>
        {error ? <ErrorMessage>{error}</ErrorMessage> : <p className="text-sm text-zinc-500">불러오는 중…</p>}
      </Modal>
    );
  }

  const snap = quote.snapshot;
  const ctx = { spec: snap.spec, sheets: snap.sheets, krwPerUsd: snap.krwPerUsd, quoteCurrency: snap.quoteCurrency };
  const calcs = calcAll(ctx);
  const incoterms = snap.spec.commercial.incoterms.value;
  const rate = rateNow ?? snap.krwPerUsd;
  const comparisons = templates ? compareWithCurrent(snap, templates, rate) : [];

  async function downloadCustomer() {
    setBusy(true);
    const msg = await downloadStoredPdf(id);
    setBusy(false);
    if (msg) setError(msg);
  }

  async function downloadInternal() {
    setBusy(true);
    try {
      const { renderInternalPdf } = await import("@/lib/quote/internal-pdf");
      const blob = await renderInternalPdf(
        buildInternalReport({ ...ctx, templates: snap.templatesUsed, meta: snap.meta, approvedAt: snap.approvedAt }),
      );
      saveBlob(blob, quoteFileName(snap.meta, "internal"));
    } catch (e) {
      console.error(e);
      setError("PDF 생성 중 오류가 발생했습니다.");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!confirm(`견적 ${quote!.quoteNo}을(를) 이력에서 삭제할까요? 되돌릴 수 없습니다.`)) return;
    const res = await removeQuote(id);
    if (res.ok) onDeleted();
    else setError(res.message);
  }

  return (
    <Modal
      wide
      title={`견적 ${quote.quoteNo} · ${snap.meta.buyerCompany || "바이어 미상"}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="danger" onClick={remove} className="mr-auto">
            삭제
          </Button>
          <Link href={`/quotes/new?quote=${id}&mode=copy`} className={buttonClass("secondary")}>
            복사해서 새 견적
          </Link>
          <Link href={`/quotes/new?quote=${id}`} className={buttonClass("primary")}>
            견적 불러오기
          </Link>
        </>
      }
    >
      <div className="space-y-6">
        {error && <ErrorMessage>{error}</ErrorMessage>}

        {/* 저장 항목 요약 */}
        <dl className="grid gap-3 text-sm sm:grid-cols-4">
          <Info label="작성일" value={formatDateTime(quote.createdAt)} />
          <Info label="최종 수정" value={formatDateTime(quote.updatedAt)} />
          <Info label="금액 승인" value={quote.approvedAt ? formatDateTime(quote.approvedAt) : "-"} />
          <Info label="바이어" value={[snap.meta.buyerCompany, snap.meta.buyerContact, snap.meta.buyerCountry].filter(Boolean).join(" · ") || "-"} />
          <div>
            <dt className="text-xs text-zinc-500">나라 폴더</dt>
            <dd className="mt-0.5">
              <select
                aria-label="나라 폴더"
                className={`${inputClass} py-1`}
                value={quote.countryId ?? ""}
                onChange={async (e) => {
                  const countryId = e.target.value || null;
                  const res = await moveQuoteToCountry(id, countryId);
                  if (!res.ok) return setError(res.message);
                  setQuote({ ...quote, countryId });
                  onMoved();
                }}
              >
                <option value="">
                  자동 ({matchCountry(quote.buyerCountry, countries)?.name ?? "미분류"})
                </option>
                {countries.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </dd>
          </div>
          <Info label="인코텀즈" value={snap.meta.incoterms || incoterms || "-"} />
          <Info label="견적 통화 · 환율" value={`${snap.quoteCurrency} · 1 USD = ${snap.krwPerUsd.toLocaleString()} KRW`} />
          <Info label="견적 총액" value={formatMoney(quote.total, quote.currency)} strong />
          <Info label="총원가 · 마진율" value={`${formatKrw(quote.totalCostKrw)} · ${pct(quote.marginPct)}`} />
        </dl>

        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={downloadCustomer} disabled={busy || !quote.hasPdf}>
            고객 발송용 PDF (저장본)
          </Button>
          <Button size="sm" onClick={downloadInternal} disabled={busy}>
            사내 관리용 원가 계산서 PDF
          </Button>
          {!quote.hasPdf && <span className="self-center text-xs text-zinc-500">PDF 없이 저장된 견적입니다.</span>}
        </div>

        {/* 제품별 적용 원가 (저장 당시) */}
        {snap.sheets.map((sheet, i) => {
          const c = calcs[i];
          const method = PRICING_METHODS.find((m) => m.key === sheet.pricingMethod)!;
          const base = snap.templatesUsed.find((t) => t.id === sheet.templateId);
          return (
            <section key={i} className="rounded-md border border-zinc-200 p-4 dark:border-zinc-800">
              <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-sm font-semibold">{comparisons[i]?.title ?? `제품 ${i + 1}`} × {sheet.quantity.toLocaleString()}대</h3>
                <span className="text-xs text-zinc-500">
                  기준 원가표: {base ? `${base.name} (당시 수정일 ${formatDateTime(base.updatedAt)})` : "없음 (직접 입력)"}
                </span>
              </div>
              <p className="mb-2 text-xs text-zinc-500">{describeScope(incoterms)}</p>
              <CostLinesTable
                lines={sheet.lines}
                currency={sheet.currency}
                quantity={sheet.quantity}
                incoterms={incoterms}
                onChange={() => {}}
                readOnly
              />
              <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-4">
                <Info label="가격 산정" value={
                    sheet.pricingMethod === "excel"
                      ? `${method.label} · 기준 금액 ${
                          !sheet.excelBase
                            ? "미입력"
                            : sheet.excelBase.kind === "usd"
                              ? `US$${sheet.excelBase.usdUnitPrice.toLocaleString("en-US")} × 환율`
                              : `${sheet.excelBase.krwAmount.toLocaleString("ko-KR")}원`
                        }`
                      : sheet.unitPriceOverride
                        ? "단가 직접 입력"
                        : `${method.label} ${sheet.pricingPct}%`
                  } />
                <Info label="최종 판매 단가" value={formatMoney(c.unitPrice, snap.quoteCurrency)} strong />
                <Info label="총액" value={formatMoney(c.total, snap.quoteCurrency)} />
                <Info label="마진율 · 가산율" value={`${pct(c.marginPct)} · ${pct(c.markupPct)}`} />
              </dl>
            </section>
          );
        })}

        {/* 과거 견적 vs 현재 원가 */}
        <section>
          <div className="mb-2 flex flex-wrap items-end justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold">현재 원가와 비교</h3>
              <p className="text-xs text-zinc-500">
                이 견적의 원가에 지금의 기준 원가표 값을 적용해 원가 · 마진 변동을 봅니다. 저장된 견적은 바뀌지 않습니다.
              </p>
            </div>
            <label className="flex items-center gap-2 text-xs text-zinc-500">
              비교 환율 (원/USD)
              <NumberInput className="w-28" min={1} value={rate} onValueChange={(v) => setRateNow(v)} />
              {rateNow !== null && rateNow !== snap.krwPerUsd && (
                <Button size="sm" variant="ghost" onClick={() => setRateNow(null)}>
                  당시 환율로
                </Button>
              )}
            </label>
          </div>
          {templates === null ? (
            <p className="text-sm text-zinc-500">현재 원가표를 불러오는 중…</p>
          ) : (
            <div className="space-y-4">
              {comparisons.map((cmp, i) => (
                <ComparisonCard key={i} cmp={cmp} costCurrency={snap.sheets[i].currency} quoteCurrency={snap.quoteCurrency} />
              ))}
            </div>
          )}
        </section>
      </div>
    </Modal>
  );
}

function Info({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div>
      <dt className="text-xs text-zinc-500">{label}</dt>
      <dd className={`mt-0.5 tabular-nums ${strong ? "text-base font-semibold" : ""}`}>{value}</dd>
    </div>
  );
}

function ComparisonCard({
  cmp,
  costCurrency,
  quoteCurrency,
}: {
  cmp: ProductComparison;
  costCurrency: "KRW" | "USD";
  quoteCurrency: "KRW" | "USD";
}) {
  const cost = (n: number) => formatMoney(n, costCurrency);
  const quote = (n: number) => formatMoney(n, quoteCurrency);
  const dCost = cmp.currentAtPastPrice.unitCost - cmp.past.unitCost;
  const dCostPct = cmp.past.unitCost > 0 ? (dCost / cmp.past.unitCost) * 100 : 0;
  const dMargin = cmp.currentAtPastPrice.marginPct - cmp.past.marginPct;

  if (cmp.status !== "ok") {
    return (
      <div className="rounded-md border border-zinc-200 p-4 text-sm dark:border-zinc-800">
        <p className="font-medium">{cmp.title}</p>
        <p className="mt-1 text-zinc-500">
          {cmp.status === "no-template"
            ? "기준 원가표 없이 직접 입력한 견적이라 현재 원가와 비교할 수 없습니다."
            : `견적에 쓴 기준 원가표${cmp.templateName ? ` '${cmp.templateName}'` : ""}가 삭제되어 비교할 수 없습니다.`}
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-md border border-zinc-200 p-4 dark:border-zinc-800">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium">
          {cmp.title} <span className="text-xs font-normal text-zinc-500">· 기준 원가표 {cmp.templateName}</span>
        </p>
        {dCost === 0 ? (
          <Badge tone="ok">원가 변동 없음</Badge>
        ) : (
          <Badge tone={dCost > 0 ? "missing" : "ok"}>
            1대당 원가 {signed(dCost, cost)} ({signed(dCostPct, (x) => `${x.toFixed(1)}%`)})
          </Badge>
        )}
      </div>

      <div className="mt-3 grid gap-4 lg:grid-cols-2">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-xs text-zinc-500">
              <th className="pb-1 text-left font-normal">1대당 원가 ({costCurrency})</th>
              <th className="pb-1 text-right font-normal">견적 당시</th>
              <th className="pb-1 text-right font-normal">현재</th>
              <th className="pb-1 text-right font-normal">변동</th>
            </tr>
          </thead>
          <tbody>
            {cmp.categories
              .filter((c) => c.past || c.current)
              .map((c) => (
                <tr key={c.label}>
                  <td className="py-0.5 text-zinc-500">{c.label}</td>
                  <td className="py-0.5 text-right tabular-nums">{cost(c.past)}</td>
                  <td className="py-0.5 text-right tabular-nums">{cost(c.current)}</td>
                  <td
                    className={`py-0.5 text-right tabular-nums ${c.current > c.past ? "text-red-600" : c.current < c.past ? "text-emerald-600" : "text-zinc-400"}`}
                  >
                    {signed(c.current - c.past, cost)}
                  </td>
                </tr>
              ))}
            <tr className="border-t border-zinc-200 font-semibold dark:border-zinc-800">
              <td className="pt-1">총원가</td>
              <td className="pt-1 text-right tabular-nums">{cost(cmp.past.unitCost)}</td>
              <td className="pt-1 text-right tabular-nums">{cost(cmp.currentAtPastPrice.unitCost)}</td>
              <td className="pt-1 text-right tabular-nums">{signed(dCost, cost)}</td>
            </tr>
          </tbody>
        </table>

        <dl className="space-y-1 rounded-md bg-zinc-50 p-3 text-sm dark:bg-zinc-950">
          <div className="flex justify-between">
            <dt className="text-zinc-500">견적 당시 단가 · 마진율</dt>
            <dd className="tabular-nums">
              {quote(cmp.past.unitPrice)} · {pct(cmp.past.marginPct)}
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-zinc-500">같은 단가로 지금 팔면 마진율</dt>
            <dd className={`tabular-nums font-semibold ${dMargin < 0 ? "text-red-600" : dMargin > 0 ? "text-emerald-600" : ""}`}>
              {pct(cmp.currentAtPastPrice.marginPct)} ({signed(dMargin, (x) => `${x.toFixed(1)}%p`)})
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-zinc-500">같은 마진 정책으로 다시 계산한 단가</dt>
            <dd className="tabular-nums">{quote(cmp.currentAtSamePolicy.unitPrice)}</dd>
          </div>
          <div className="flex justify-between text-xs text-zinc-500">
            <dt>1대당 마진 (원화)</dt>
            <dd className="tabular-nums">
              {formatKrw(cmp.past.marginKrwPerUnit)} → {formatKrw(cmp.currentAtPastPrice.marginKrwPerUnit)}
            </dd>
          </div>
        </dl>
      </div>

      <details className="mt-3">
        <summary className="cursor-pointer text-xs text-zinc-500">
          견적 이후 기준 원가표 변경 내역 {cmp.baseChanges.length}건
        </summary>
        <ChangeList changes={cmp.baseChanges.map(describeChange)} />
      </details>
    </div>
  );
}

/** 목록의 바이어 국가 · 폴더 표시 */
function CountryLabel({ quote, countries }: { quote: QuoteListItem; countries: QuoteCountry[] }) {
  const f = folderOf(quote, countries);
  const c = countries.find((x) => x.id === f);
  if (!quote.buyerCountry && !c) return null;
  return (
    <span className="block text-xs text-zinc-500">
      {c && flagOf(c.code) && <span className="mr-0.5">{flagOf(c.code)}</span>}
      {quote.buyerCountry || c?.name}
      {quote.countryId && c && <span className="ml-1 text-blue-700">· {c.name} 폴더 (직접 지정)</span>}
    </span>
  );
}
