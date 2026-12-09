"use client";

import { useState } from "react";
import type { RfqAnalysis } from "@/lib/rfq/schema";
import { calcQuote, formatUsd } from "@/lib/quote/calc";
import type { CostSheet } from "@/lib/quote/types";
import type { QuoteItem, QuoteMeta } from "@/lib/quote/pdf";
import { Button, Card, ErrorMessage, inputClass, Notice } from "@/components/ui";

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

const SPEC_LINES = [
  ["Capacity", "capacity"],
  ["Primary Voltage", "primary_voltage"],
  ["Secondary Voltage", "secondary_voltage"],
  ["Frequency", "frequency"],
  ["Phase", "phase"],
  ["Winding", "winding_material"],
  ["Cooling", "cooling"],
  ["Feed", "loop_radial"],
  ["Connection", "connection"],
] as const;

function buildItems(spec: RfqAnalysis, sheets: CostSheet[], krwPerUsd: number): QuoteItem[] {
  return spec.products.map((p, i) => {
    const sheet = sheets[i];
    const calc = sheet ? calcQuote(sheet, krwPerUsd) : null;
    const specLines = SPEC_LINES.flatMap(([label, key]) => (p[key].value ? [`${label}: ${p[key].value}`] : []));
    return {
      description: p.product_type.value ?? p.product_name ?? `Item ${i + 1}`,
      specLines: [...specLines, ...p.other_specs.filter((s) => s.trim())],
      quantity: sheet?.quantity ?? 1,
      unit: (sheet?.quantity ?? 1) > 1 ? "Units" : "Unit",
      unitPriceUsd: calc?.unitPriceUsd ?? 0,
    };
  });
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
  krwPerUsd,
  meta,
  onMetaChange,
  onBack,
}: {
  spec: RfqAnalysis;
  sheets: CostSheet[];
  krwPerUsd: number;
  meta: QuoteMeta;
  onMetaChange: (meta: QuoteMeta) => void;
  onBack: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const items = buildItems(spec, sheets, krwPerUsd);
  const total = items.reduce((sum, i) => sum + i.unitPriceUsd * i.quantity, 0);
  const nonLatin =
    Object.values(meta).some(hasNonLatin) ||
    items.some((i) => hasNonLatin(i.description) || i.specLines.some(hasNonLatin));

  async function download() {
    setBusy(true);
    setError(null);
    try {
      const { downloadQuotePdf } = await import("@/lib/quote/pdf");
      await downloadQuotePdf(meta, items);
    } catch (e) {
      console.error(e);
      setError("PDF 생성 중 오류가 발생했습니다. 다시 시도해 주세요.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <Card
        title="5. 영문 견적서 PDF"
        description="견적서에 들어갈 정보를 확인하고 PDF를 다운로드하세요. 단가는 4단계에서 승인한 금액입니다."
        actions={
          <Button variant="primary" onClick={download} disabled={busy}>
            {busy ? "PDF 생성 중…" : "PDF 다운로드"}
          </Button>
        }
      >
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
            <Notice>한글 등 영문 외 문자가 있습니다. 영문 견적서의 기본 글꼴로는 표시되지 않으니 영문으로 입력하세요.</Notice>
          </div>
        )}
        {error && (
          <div className="mt-4">
            <ErrorMessage>{error}</ErrorMessage>
          </div>
        )}
      </Card>

      <Card title="견적 품목 미리보기">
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
                  <td className="py-2 pr-2 text-right tabular-nums">{formatUsd(item.unitPriceUsd)}</td>
                  <td className="py-2 text-right tabular-nums">{formatUsd(item.unitPriceUsd * item.quantity)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={4} className="py-2 pr-2 text-right font-semibold">
                  TOTAL ({meta.incoterms || "-"})
                </td>
                <td className="py-2 text-right font-bold tabular-nums">{formatUsd(total)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </Card>

      <div className="flex justify-start">
        <Button onClick={onBack}>← 단가 · 승인</Button>
      </div>
    </div>
  );
}
