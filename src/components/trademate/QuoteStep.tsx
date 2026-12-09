"use client";

import { useEffect, useRef, useState } from "react";
import type { RfqAnalysis } from "@/lib/rfq/schema";
import { formatMoney } from "@/lib/quote/calc";
import { DEFAULT_COMPANY, loadCompany, readLogo, saveCompany, type CompanyProfile } from "@/lib/quote/company";
import { saveBlob } from "@/lib/quote/pdf-fonts";
import { buildInternalReport, buildQuoteItems, quoteFileName, type QuoteMeta } from "@/lib/quote/report";
import type { CostSheet, CostTemplate, Currency } from "@/lib/quote/types";
import { Badge, Button, Card, ErrorMessage, inputClass, Modal, Notice } from "@/components/ui";

const VALID_DAYS = 30;

const ymd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const pad = (n: number) => String(n).padStart(2, "0");

/** 새 견적번호 — 초 단위까지 넣어 겹치지 않게 (예: TM-20261209-143205) */
export function newQuoteNo(now = new Date()) {
  return `TM-${ymd(now).replace(/-/g, "")}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
}

export function createInitialMeta(spec: RfqAnalysis, company: CompanyProfile = DEFAULT_COMPANY): QuoteMeta {
  const now = new Date();
  const valid = new Date(now);
  valid.setDate(valid.getDate() + VALID_DAYS);
  const c = spec.commercial;
  return {
    quoteNo: newQuoteNo(now),
    date: ymd(now),
    validUntil: ymd(valid),
    sellerName: company.name,
    sellerAddress: company.address,
    sellerContact: company.contact,
    buyerCompany: spec.buyer.company ?? "",
    buyerContact: spec.buyer.contact_name ?? "",
    buyerCountry: spec.buyer.country ?? "",
    incoterms: c.incoterms.value ?? "",
    paymentTerms: c.payment_terms.value ?? "",
    delivery: c.delivery.value ?? "",
    notes: "",
  };
}

/** 기존 견적을 복사할 때: 번호·날짜만 새로, 나머지 조건은 그대로 */
export function renewMeta(meta: QuoteMeta): QuoteMeta {
  const now = new Date();
  const valid = new Date(now);
  valid.setDate(valid.getDate() + VALID_DAYS);
  return { ...meta, quoteNo: newQuoteNo(now), date: ymd(now), validUntil: ymd(valid) };
}

type Field = { key: keyof QuoteMeta; label: string; wide?: boolean; multiline?: boolean; placeholder?: string };

const SELLER_FIELDS: Field[] = [
  { key: "sellerName", label: "회사명 (Seller)" },
  { key: "sellerAddress", label: "주소", wide: true },
  { key: "sellerContact", label: "연락처", wide: true },
];

const QUOTE_FIELDS: Field[] = [
  { key: "quoteNo", label: "Quotation No." },
  { key: "date", label: "Date (발행일)" },
  { key: "validUntil", label: "Valid Until (유효기간)" },
  { key: "buyerCompany", label: "Buyer Company" },
  { key: "buyerContact", label: "Buyer Contact (Attn)" },
  { key: "buyerCountry", label: "Buyer Country" },
  { key: "incoterms", label: "Price Terms (Incoterms)", placeholder: "정보 없음 — 입력 필요" },
  { key: "paymentTerms", label: "Payment Terms", placeholder: "정보 없음 — 입력 필요" },
  { key: "delivery", label: "Delivery (납기)", placeholder: "정보 없음 — 입력 필요" },
  { key: "notes", label: "Remarks (기타 특이사항)", wide: true, multiline: true, placeholder: "예: Prices are based on the specifications stated above." },
];

/** 고객용 PDF 기본 글꼴(Helvetica)은 한글을 표시하지 못한다 */
const hasNonLatin = (s: string) => /[^\u0000-ɏ -⁯]/.test(s);

type Preview = { kind: "customer" | "internal"; url: string; blob: Blob; fileName: string };

/**
 * view = "review": STEP 6. 영문 견적서 내용 확인 (회사 정보 · 로고, 견적 조건, 견적서 미리보기)
 * view = "pdf":    STEP 7. PDF 생성 및 다운로드
 */
export function QuoteStep({
  view,
  onNext,
  spec,
  sheets,
  templatesUsed,
  krwPerUsd,
  quoteCurrency,
  approvedAt,
  meta,
  savedAt,
  onMetaChange,
  onSaveQuote,
  onWriteEmail,
  onBack,
}: {
  view: "review" | "pdf";
  /** review → pdf 단계로 */
  onNext: () => void;
  spec: RfqAnalysis;
  sheets: CostSheet[];
  /** 견적에 쓴 기준 원가표 (불러온 과거 견적이면 당시 원가표) */
  templatesUsed: CostTemplate[];
  krwPerUsd: number;
  quoteCurrency: Currency;
  approvedAt: string | null;
  meta: QuoteMeta;
  /** 견적 이력에 마지막으로 저장한 시각 */
  savedAt: string | null;
  onMetaChange: (meta: QuoteMeta) => void;
  /** 견적 이력에 저장 (고객용 PDF base64 포함). 결과 메시지를 돌려준다 */
  onSaveQuote: (customerPdfBase64: string | null) => Promise<{ ok: boolean; message: string }>;
  /** 견적서 첨부 안내 이메일 작성으로 이동 */
  onWriteEmail: () => void;
  onBack: () => void;
}) {
  const [busy, setBusy] = useState<"customer" | "internal" | "save" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  // QuoteStep은 사용자가 6단계 이후로 이동한 뒤에만 그려지므로 브라우저 저장값을 바로 읽어도 된다
  const [logo, setLogo] = useState<string | null>(() => loadCompany().logo);
  const logoInput = useRef<HTMLInputElement>(null);

  const ctx = { spec, sheets, krwPerUsd, quoteCurrency };
  const items = buildQuoteItems(ctx);
  const total = items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
  const money = (n: number) => formatMoney(n, quoteCurrency);
  /** 견적서 표기 (PDF와 같게: 통화는 머리글에, 금액은 숫자만) */
  const plain = (n: number) =>
    n.toLocaleString("en-US", { minimumFractionDigits: quoteCurrency === "USD" ? 2 : 0, maximumFractionDigits: quoteCurrency === "USD" ? 2 : 0 });
  const customerTexts = [...QUOTE_FIELDS, ...SELLER_FIELDS].map((f) => meta[f.key]);
  const nonLatin =
    customerTexts.some(hasNonLatin) || items.some((i) => hasNonLatin(i.description) || i.specLines.some(hasNonLatin));
  const missingTerms = (["incoterms", "paymentTerms", "delivery"] as const).filter((k) => !meta[k].trim());

  // 미리보기 URL 정리
  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview.url);
  }, [preview]);

  async function makePreview(kind: "customer" | "internal") {
    setBusy(kind);
    setError(null);
    setNotice(null);
    try {
      let blob: Blob;
      if (kind === "customer") {
        const { renderQuotePdf } = await import("@/lib/quote/pdf");
        blob = await renderQuotePdf(meta, items, quoteCurrency, logo);
      } else {
        const { renderInternalPdf } = await import("@/lib/quote/internal-pdf");
        blob = await renderInternalPdf(buildInternalReport({ ...ctx, templates: templatesUsed, meta, approvedAt }));
      }
      setPreview({ kind, blob, url: URL.createObjectURL(blob), fileName: quoteFileName(meta, kind) });
    } catch (e) {
      console.error(e);
      setError("PDF 생성 중 오류가 발생했습니다. 다시 시도해 주세요.");
    } finally {
      setBusy(null);
    }
  }

  async function blobToBase64(blob: Blob): Promise<string> {
    const buf = new Uint8Array(await blob.arrayBuffer());
    let bin = "";
    for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
    return btoa(bin);
  }

  /** 확인한 PDF 다운로드. 고객용이면 견적 이력에도 PDF와 함께 저장한다 (spec 7) */
  async function confirmDownload() {
    if (!preview) return;
    saveBlob(preview.blob, preview.fileName);
    const kind = preview.kind;
    const blob = preview.blob;
    setPreview(null);
    if (kind === "customer") {
      setBusy("save");
      const res = await onSaveQuote(await blobToBase64(blob));
      setBusy(null);
      (res.ok ? setNotice : setError)(res.message);
    }
  }

  async function saveOnly() {
    setBusy("save");
    setError(null);
    setNotice(null);
    const res = await onSaveQuote(null);
    setBusy(null);
    (res.ok ? setNotice : setError)(res.message);
  }

  async function changeLogo(file: File | undefined) {
    if (!file) return;
    try {
      const data = await readLogo(file);
      setLogo(data);
      saveCompany({ ...currentCompany(), logo: data });
    } catch (e) {
      setError(e instanceof Error ? e.message : "로고를 읽지 못했습니다.");
    }
  }

  const currentCompany = (): CompanyProfile => ({
    name: meta.sellerName,
    address: meta.sellerAddress,
    contact: meta.sellerContact,
    logo,
  });

  function renderField({ key, label, wide, multiline, placeholder }: Field) {
    return (
      <label key={key} className={`text-xs text-zinc-500 ${wide ? "sm:col-span-3" : ""}`}>
        {label}
        {multiline ? (
          <textarea
            rows={3}
            value={meta[key]}
            placeholder={placeholder}
            onChange={(e) => onMetaChange({ ...meta, [key]: e.target.value })}
            className={`${inputClass} mt-1`}
          />
        ) : (
          <input
            value={meta[key]}
            placeholder={placeholder}
            onChange={(e) => onMetaChange({ ...meta, [key]: e.target.value })}
            className={`${inputClass} mt-1`}
          />
        )}
      </label>
    );
  }

  const previewModal = preview && (
    <Modal
      wide
      title={preview.kind === "customer" ? "고객 발송용 견적서 미리보기" : "사내 관리용 원가 계산서 미리보기"}
      onClose={() => setPreview(null)}
      footer={
        <>
          <span className="mr-auto text-xs text-zinc-500">{preview.fileName}</span>
          <Button onClick={() => setPreview(null)}>닫고 수정하기</Button>
          <Button variant="primary" onClick={confirmDownload}>
            {preview.kind === "customer" ? "확인했습니다 · 다운로드 및 이력 저장" : "확인했습니다 · 다운로드"}
          </Button>
        </>
      }
    >
      <iframe title="PDF 미리보기" src={preview.url} className="h-[70vh] w-full rounded border border-zinc-200" />
    </Modal>
  );

  /* STEP 7. PDF 생성 및 다운로드 */
  if (view === "pdf") {
    return (
      <div className="space-y-6">
        <Card
          title="PDF 생성 및 다운로드"
          description="PDF를 만들어 미리보기로 최종 확인한 뒤 다운로드하세요. 단가는 5단계에서 승인한 금액입니다."
          actions={savedAt ? <Badge tone="ok">✓ 견적 이력 저장됨</Badge> : <Badge tone="missing">이력 미저장</Badge>}
        >
          <dl className="mb-5 grid gap-3 rounded-lg bg-slate-50 p-4 text-sm sm:grid-cols-4">
            <div>
              <dt className="text-xs text-slate-500">견적 번호</dt>
              <dd className="font-medium">{meta.quoteNo}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">바이어</dt>
              <dd className="font-medium">{meta.buyerCompany || "-"}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">조건</dt>
              <dd className="font-medium">{meta.incoterms || "-"}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">견적 총액</dt>
              <dd className="text-base font-bold tabular-nums text-blue-800">{money(total)}</dd>
            </div>
          </dl>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="flex flex-col rounded-xl border border-blue-200 bg-blue-50 p-5">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-semibold text-slate-900">고객 발송용 견적서 (Official Quotation)</h3>
                <Badge tone="info">영문</Badge>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                품목 · 사양, 단가, 거래 조건만 들어갑니다. BOM 단가 · 외주비 · 포장비 · 물류비 · 원가 · 마진율은 표시되지 않습니다.
                다운로드하면 견적 이력에 PDF와 함께 저장됩니다.
              </p>
              <p className="mt-2 break-all font-mono text-xs text-slate-500">{quoteFileName(meta, "customer")}</p>
              <Button className="mt-4 self-start" variant="primary" onClick={() => makePreview("customer")} disabled={busy !== null}>
                {busy === "customer" ? "PDF 생성 중…" : "⬇ PDF 미리보기 · 다운로드"}
              </Button>
            </div>
            <div className="flex flex-col rounded-xl border border-orange-200 bg-orange-50 p-5">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-semibold text-slate-900">사내 관리용 원가 계산서 (Internal Cost Sheet)</h3>
                <Badge tone="missing">외부 발송 금지</Badge>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-slate-600">
                제품 사양, 수량, BOM 상세 · 외주비 · 포장비 · 물류비 · 기타 비용, 총원가, 환율, 목표 마진율, 견적 단가 · 총액, 결재란
              </p>
              <p className="mt-2 break-all font-mono text-xs text-slate-500">{quoteFileName(meta, "internal")}</p>
              <Button className="mt-4 self-start" onClick={() => makePreview("internal")} disabled={busy !== null}>
                {busy === "internal" ? "PDF 생성 중…" : "⬇ PDF 미리보기 · 다운로드"}
              </Button>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Button size="sm" onClick={saveOnly} disabled={busy !== null}>
              {busy === "save" ? "저장 중…" : "PDF 없이 견적 이력에만 저장"}
            </Button>
            {notice && <span className="text-sm text-emerald-700">{notice}</span>}
          </div>
          {error && (
            <div className="mt-3">
              <ErrorMessage>{error}</ErrorMessage>
            </div>
          )}
        </Card>

        <div className="flex flex-wrap justify-between gap-2">
          <Button onClick={onBack}>← 견적서 내용 확인</Button>
          <Button variant="primary" onClick={onWriteEmail}>
            견적서 첨부 안내 이메일 작성 →
          </Button>
        </div>
        {previewModal}
      </div>
    );
  }

  /* STEP 6. 영문 견적서 내용 확인 */
  return (
    <div className="space-y-6">
      {/* 회사 정보 · 로고 */}
      <Card
        title="회사 정보 · 로고"
        description="고객 발송용 견적서 머리글에 들어갑니다. '기본값으로 저장'하면 다음 견적부터 자동으로 채워집니다."
        actions={
          <Button
            size="sm"
            onClick={() => setNotice(saveCompany(currentCompany()) ? "회사 정보를 기본값으로 저장했습니다." : "브라우저에 저장하지 못했습니다.")}
          >
            기본값으로 저장
          </Button>
        }
      >
        <div className="grid gap-4 sm:grid-cols-[10rem_1fr]">
          <div>
            <div className="flex h-20 items-center justify-center rounded-md border border-dashed border-zinc-300 bg-zinc-50 p-2 dark:border-zinc-700 dark:bg-zinc-950">
              {logo ? (
                // eslint-disable-next-line @next/next/no-img-element -- 사용자가 올린 data URL 미리보기
                <img src={logo} alt="회사 로고" className="max-h-full max-w-full object-contain" />
              ) : (
                <span className="text-xs text-zinc-400">로고 없음</span>
              )}
            </div>
            <input
              ref={logoInput}
              type="file"
              accept="image/png,image/jpeg"
              className="hidden"
              onChange={(e) => {
                void changeLogo(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <div className="mt-2 flex gap-1">
              <Button size="sm" onClick={() => logoInput.current?.click()}>
                {logo ? "로고 변경" : "로고 올리기"}
              </Button>
              {logo && (
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => {
                    setLogo(null);
                    saveCompany({ ...currentCompany(), logo: null });
                  }}
                >
                  삭제
                </Button>
              )}
            </div>
            <p className="mt-1 text-xs text-zinc-400">PNG · JPG, 300KB 이하</p>
          </div>
          <div className="grid content-start gap-3 sm:grid-cols-3">{SELLER_FIELDS.map(renderField)}</div>
        </div>
      </Card>

      <Card
        title="견적서 기본 정보"
        description="고객 발송용 영문 견적서에 들어갈 내용입니다. 영문으로 입력하세요."
        actions={savedAt ? <Badge tone="ok">✓ 견적 이력 저장됨</Badge> : undefined}
      >
        <div className="grid gap-3 sm:grid-cols-3">{QUOTE_FIELDS.map(renderField)}</div>
        {missingTerms.length > 0 && (
          <div className="mt-4">
            <Notice>Incoterms · 결제 조건 · 납기 중 비어 있는 항목이 있습니다. 견적서에는 &lsquo;-&rsquo;로 표시됩니다.</Notice>
          </div>
        )}
        {nonLatin && (
          <div className="mt-4">
            <Notice>
              한글 등 영문 외 문자가 있습니다. 고객 발송용 영문 견적서의 기본 글꼴로는 표시되지 않으니 영문으로 입력하세요.
              (사내 관리용 PDF는 한글을 지원합니다.)
            </Notice>
          </div>
        )}
      </Card>

      {/* 견적서 미리보기 (spec 9) — 실제 PDF와 같은 구성, 원가 · 마진 정보 없음 */}
      <Card
        title="견적서 미리보기"
        description="고객에게 보내질 견적서 모습입니다. 내용을 확인한 뒤 다음 단계에서 PDF를 만드세요."
        actions={<Badge tone="info">원가 · 마진 미포함</Badge>}
      >
        <div className="overflow-x-auto rounded-lg bg-slate-200/70 p-3 sm:p-6">
          {/* 색은 PDF(src/lib/quote/pdf.tsx QUOTE_COLORS)와 같다: 네이비 #0c1a36 · #1d3c72, 포인트 #0ea5e9 */}
          <article className="mx-auto min-w-[40rem] max-w-3xl overflow-hidden rounded-sm bg-white text-[13px] text-[#0f172a] shadow-xl">
            <header className="flex items-end justify-between gap-6 bg-[#0c1a36] px-8 pt-7 pb-6">
              <div>
                {logo && (
                  <span className="mb-3 inline-block rounded bg-white p-1.5">
                    {/* eslint-disable-next-line @next/next/no-img-element -- 사용자가 올린 data URL 미리보기 */}
                    <img src={logo} alt="" className="max-h-10 max-w-[9rem] object-contain" />
                  </span>
                )}
                <h3 className="text-3xl font-bold tracking-[0.2em] text-white">QUOTATION</h3>
                <p className="mt-1 text-xs tracking-wider text-[#bae6fd]">No. {meta.quoteNo}</p>
              </div>
              <div className="max-w-[16rem] text-right text-xs leading-relaxed text-slate-300">
                <p className="text-sm font-semibold text-white">{meta.sellerName || "-"}</p>
                <p>{meta.sellerAddress}</p>
                <p>{meta.sellerContact}</p>
              </div>
            </header>
            <div className="h-1 bg-[#0ea5e9]" />

            <div className="px-8 pt-6 pb-8">
              <div className="grid grid-cols-2 gap-4">
                <div className="rounded-sm border-l-[3px] border-[#1d3c72] bg-[#eef3fa] px-3.5 py-3">
                  <p className="text-[10px] font-bold tracking-[0.15em] text-[#1d3c72]">BILL TO</p>
                  <p className="mt-1 text-[15px] font-bold text-[#0c1a36]">{meta.buyerCompany || "-"}</p>
                  {meta.buyerContact && <p className="text-xs">Attn: {meta.buyerContact}</p>}
                  {meta.buyerCountry && <p className="text-xs">{meta.buyerCountry}</p>}
                </div>
                <div className="rounded-sm border-l-[3px] border-[#1d3c72] bg-[#eef3fa] px-3.5 py-3 text-xs leading-relaxed">
                  <p className="text-[10px] font-bold tracking-[0.15em] text-[#1d3c72]">QUOTATION DETAILS</p>
                  <dl className="mt-1 grid grid-cols-[6rem_1fr]">
                    {[
                      ["Quotation No.", meta.quoteNo],
                      ["Date", meta.date],
                      ["Valid Until", meta.validUntil],
                      ["Incoterms", meta.incoterms || "-"],
                    ].map(([k, v]) => (
                      <div key={k} className="contents">
                        <dt className="text-[#64748b]">{k}</dt>
                        <dd className="font-semibold text-[#0c1a36]">{v}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              </div>

              <table className="mt-6 w-full border border-[#dbe3ef]">
                <thead className="bg-[#0c1a36] text-left text-xs text-white">
                  <tr>
                    <th className="p-2.5 font-semibold">No.</th>
                    <th className="p-2.5 font-semibold">Description</th>
                    <th className="p-2.5 text-right font-semibold">Q&apos;ty</th>
                    <th className="p-2.5 text-right font-semibold">Unit Price ({quoteCurrency})</th>
                    <th className="p-2.5 text-right font-semibold">Amount ({quoteCurrency})</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item, i) => (
                    <tr key={i} className={`border-t border-[#dbe3ef] align-top ${i % 2 === 1 ? "bg-[#f6f9fc]" : ""}`}>
                      <td className="p-2.5 font-bold text-[#0ea5e9]">{String(i + 1).padStart(2, "0")}</td>
                      <td className="p-2.5">
                        <p className="font-bold text-[#0c1a36]">{item.description}</p>
                        {item.specLines.map((l) => (
                          <p key={l} className="text-xs text-[#64748b]">
                            {l}
                          </p>
                        ))}
                      </td>
                      <td className="p-2.5 text-right tabular-nums">
                        {item.quantity.toLocaleString()} {item.unit}
                      </td>
                      <td className="p-2.5 text-right tabular-nums">{plain(item.unitPrice)}</td>
                      <td className="p-2.5 text-right font-semibold text-[#0c1a36] tabular-nums">{plain(item.unitPrice * item.quantity)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="mt-3 flex justify-end">
                <div className="min-w-[17rem] rounded border-b-[3px] border-[#0ea5e9] bg-[#0c1a36] px-5 py-3 text-right">
                  <p className="text-[10px] tracking-[0.12em] text-[#bae6fd]">TOTAL AMOUNT ({meta.incoterms || "-"})</p>
                  <p className="mt-0.5 text-xl font-bold text-white tabular-nums">
                    {quoteCurrency} {plain(total)}
                  </p>
                </div>
              </div>

              <section className="mt-6">
                <h4 className="inline-block border-b-2 border-[#0ea5e9] pb-1 text-[11px] font-bold tracking-[0.15em] text-[#0c1a36]">
                  TERMS AND CONDITIONS
                </h4>
                <dl className="mt-1 text-xs">
                  {[
                    ["Price Terms", meta.incoterms || "-"],
                    ["Payment Terms", meta.paymentTerms || "-"],
                    ["Delivery", meta.delivery || "-"],
                    ["Validity", `This quotation is valid until ${meta.validUntil}.`],
                    ["Currency", quoteCurrency === "USD" ? "US Dollars (USD)" : "Korean Won (KRW)"],
                  ].map(([k, v]) => (
                    <div key={k} className="grid grid-cols-[8rem_1fr] border-b border-[#dbe3ef] py-1.5">
                      <dt className="font-semibold text-[#1d3c72]">{k}</dt>
                      <dd>{v}</dd>
                    </div>
                  ))}
                </dl>
              </section>

              {meta.notes.trim() && (
                <section className="mt-5">
                  <h4 className="inline-block border-b-2 border-[#0ea5e9] pb-1 text-[11px] font-bold tracking-[0.15em] text-[#0c1a36]">
                    REMARKS
                  </h4>
                  <p className="mt-2 whitespace-pre-line rounded-sm bg-[#f6f9fc] p-2.5 text-xs">{meta.notes}</p>
                </section>
              )}

              <div className="mt-8 flex justify-end">
                <div className="w-52 border-t border-[#0c1a36] pt-1.5 text-center text-xs">
                  <p className="text-[#64748b]">Authorized Signature</p>
                  <p className="font-semibold">{meta.sellerName || "-"}</p>
                </div>
              </div>
            </div>

            <footer className="flex items-center justify-between border-t-2 border-[#0ea5e9] bg-[#0c1a36] px-8 py-2.5 text-[11px] text-slate-300">
              <span>Thank you for your inquiry. We look forward to working with you.</span>
              <span>{meta.quoteNo}</span>
            </footer>
          </article>
        </div>
      </Card>

      <div className="flex flex-wrap justify-between gap-2">
        <Button onClick={onBack}>← 원가 수정 및 계산</Button>
        <Button variant="primary" onClick={onNext}>
          다음: PDF 생성 및 다운로드 →
        </Button>
      </div>

      {previewModal}
    </div>
  );
}
