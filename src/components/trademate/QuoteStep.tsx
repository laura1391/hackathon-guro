"use client";

import { useState } from "react";
import type { RfqAnalysis } from "@/lib/rfq/schema";
import { formatMoney } from "@/lib/quote/calc";
import { buildInternalReport, buildQuoteItems, type QuoteMeta } from "@/lib/quote/report";
import type { CostSheet, CostTemplate, Currency } from "@/lib/quote/types";
import { Badge, Button, Card, ErrorMessage, inputClass, Notice } from "@/components/ui";

const VALID_DAYS = 30;

const ymd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function createInitialMeta(spec: RfqAnalysis): QuoteMeta {
  const now = new Date();
  const valid = new Date(now);
  valid.setDate(valid.getDate() + VALID_DAYS);
  const c = spec.commercial;
  return {
    quoteNo: `TM-${ymd(now).replace(/-/g, "")}-${String(now.getHours()).padStart(2, "0")}${String(now.getMinutes()).padStart(2, "0")}`,
    date: ymd(now),
    validUntil: ymd(valid),
    sellerName: "Your Company Co., Ltd.",
    sellerAddress: "Address, Republic of Korea",
    sellerContact: "Tel. +82-00-0000-0000 / sales@yourcompany.com",
    buyerCompany: spec.buyer.company ?? "",
    buyerContact: spec.buyer.contact_name ?? "",
    buyerCountry: spec.buyer.country ?? "",
    incoterms: c.incoterms.value ?? "",
    paymentTerms: c.payment_terms.value ?? "",
    delivery: c.delivery.value ?? "",
    notes: "",
  };
}

const META_FIELDS: { key: keyof QuoteMeta; label: string; wide?: boolean; multiline?: boolean }[] = [
  { key: "quoteNo", label: "Quotation No." },
  { key: "date", label: "Date" },
  { key: "validUntil", label: "Valid Until" },
  { key: "sellerName", label: "Seller (우리 회사)" },
  { key: "sellerAddress", label: "Seller Address", wide: true },
  { key: "sellerContact", label: "Seller Contact", wide: true },
  { key: "buyerCompany", label: "Buyer Company" },
  { key: "buyerContact", label: "Buyer Contact (Attn)" },
  { key: "buyerCountry", label: "Buyer Country" },
  { key: "incoterms", label: "Price Terms (Incoterms)" },
  { key: "paymentTerms", label: "Payment Terms" },
  { key: "delivery", label: "Delivery" },
  { key: "notes", label: "Remarks", wide: true, multiline: true },
];

/** PDF 기본 글꼴(Helvetica)은 한글을 표시하지 못한다 */
const hasNonLatin = (s: string) => /[^\u0000-ɏ -⁯]/.test(s);

export function QuoteStep({
  spec,
  sheets,
  templates,
  krwPerUsd,
  quoteCurrency,
  approvedAt,
  meta,
  onMetaChange,
  onWriteEmail,
  onBack,
}: {
  spec: RfqAnalysis;
  sheets: CostSheet[];
  templates: CostTemplate[];
  krwPerUsd: number;
  quoteCurrency: Currency;
  approvedAt: string | null;
  meta: QuoteMeta;
  onMetaChange: (meta: QuoteMeta) => void;
  /** 견적서 첨부 안내 이메일 작성으로 이동 */
  onWriteEmail: () => void;
  onBack: () => void;
}) {
  const [busy, setBusy] = useState<"customer" | "internal" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ctx = { spec, sheets, krwPerUsd, quoteCurrency };
  const items = buildQuoteItems(ctx);
  const total = items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
  const money = (n: number) => formatMoney(n, quoteCurrency);
  const nonLatin =
    Object.values(meta).some(hasNonLatin) ||
    items.some((i) => hasNonLatin(i.description) || i.specLines.some(hasNonLatin));

  async function download(kind: "customer" | "internal") {
    setBusy(kind);
    setError(null);
    try {
      if (kind === "customer") {
        const { downloadQuotePdf } = await import("@/lib/quote/pdf");
        await downloadQuotePdf(meta, items, quoteCurrency);
      } else {
        const { downloadInternalPdf } = await import("@/lib/quote/internal-pdf");
        await downloadInternalPdf(buildInternalReport({ ...ctx, templates, meta, approvedAt }));
      }
    } catch (e) {
      console.error(e);
      setError("PDF 생성 중 오류가 발생했습니다. 다시 시도해 주세요.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-6">
      <Card
        title="5. 견적서 PDF"
        description="견적서에 들어갈 정보를 확인하고 PDF를 다운로드하세요. 단가는 4단계에서 승인한 금액입니다."
      >
        <div className="mb-5 grid gap-3 sm:grid-cols-2">
          <div className="rounded-md border border-blue-200 bg-blue-50 p-4 dark:border-blue-900 dark:bg-blue-950/40">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold">고객 발송용 견적서</h3>
              <Badge tone="info">영문</Badge>
            </div>
            <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
              품목·사양, 견적 단가, 거래 조건만 들어갑니다. 원가와 마진은 포함되지 않습니다.
            </p>
            <Button className="mt-3" variant="primary" onClick={() => download("customer")} disabled={busy !== null}>
              {busy === "customer" ? "PDF 생성 중…" : "고객 발송용 PDF 다운로드"}
            </Button>
          </div>
          <div className="rounded-md border border-red-200 bg-red-50 p-4 dark:border-red-900 dark:bg-red-950/40">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold">사내 관리용 원가 검토서</h3>
              <Badge tone="missing">외부 발송 금지</Badge>
            </div>
            <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
              원가 구성, 인코텀즈 반영 범위, 마진, 기준 원가표 대비 변경 내역, 누락 경고, 결재란이 들어갑니다.
            </p>
            <Button className="mt-3" onClick={() => download("internal")} disabled={busy !== null}>
              {busy === "internal" ? "PDF 생성 중…" : "사내 관리용 PDF 다운로드"}
            </Button>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          {META_FIELDS.map(({ key, label, wide, multiline }) => (
            <label key={key} className={`text-xs text-zinc-500 ${wide ? "sm:col-span-3" : ""}`}>
              {label}
              {multiline ? (
                <textarea
                  rows={3}
                  value={meta[key]}
                  placeholder="예: Prices are based on the specifications stated above."
                  onChange={(e) => onMetaChange({ ...meta, [key]: e.target.value })}
                  className={`${inputClass} mt-1`}
                />
              ) : (
                <input
                  value={meta[key]}
                  placeholder={key === "incoterms" || key === "paymentTerms" || key === "delivery" ? "정보 없음 — 입력 필요" : ""}
                  onChange={(e) => onMetaChange({ ...meta, [key]: e.target.value })}
                  className={`${inputClass} mt-1`}
                />
              )}
            </label>
          ))}
        </div>
        {nonLatin && (
          <div className="mt-4">
            <Notice>
              한글 등 영문 외 문자가 있습니다. 고객 발송용 영문 견적서의 기본 글꼴로는 표시되지 않으니 영문으로
              입력하세요. (사내 관리용 PDF는 한글을 지원합니다.)
            </Notice>
          </div>
        )}
        {error && (
          <div className="mt-4">
            <ErrorMessage>{error}</ErrorMessage>
          </div>
        )}
      </Card>

      <Card title="고객 발송용 견적서 미리보기">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[40rem] text-sm">
            <thead>
              <tr className="border-b border-zinc-200 text-left text-xs text-zinc-500 dark:border-zinc-800">
                <th className="py-2 pr-2 font-medium">No.</th>
                <th className="py-2 pr-2 font-medium">Description</th>
                <th className="py-2 pr-2 text-right font-medium">Q&apos;ty</th>
                <th className="py-2 pr-2 text-right font-medium">Unit Price</th>
                <th className="py-2 text-right font-medium">Amount</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item, i) => (
                <tr key={i} className="border-b border-zinc-100 align-top dark:border-zinc-800">
                  <td className="py-2 pr-2">{i + 1}</td>
                  <td className="py-2 pr-2">
                    <p className="font-medium">{item.description}</p>
                    <p className="text-xs text-zinc-500">{item.specLines.join(" · ")}</p>
                  </td>
                  <td className="py-2 pr-2 text-right tabular-nums">
                    {item.quantity.toLocaleString()} {item.unit}
                  </td>
                  <td className="py-2 pr-2 text-right tabular-nums">{money(item.unitPrice)}</td>
                  <td className="py-2 text-right tabular-nums">{money(item.unitPrice * item.quantity)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={4} className="py-2 pr-2 text-right font-semibold">
                  TOTAL ({meta.incoterms || "-"})
                </td>
                <td className="py-2 text-right font-bold tabular-nums">{money(total)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </Card>

      <div className="flex flex-wrap justify-between gap-2">
        <Button onClick={onBack}>← 단가 · 승인</Button>
        <Button variant="primary" onClick={onWriteEmail}>
          견적서 첨부 안내 이메일 작성 →
        </Button>
      </div>
    </div>
  );
}
