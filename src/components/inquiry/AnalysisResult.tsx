"use client";

import { useState, type ReactNode } from "react";
import {
  REQUIRED_COMMERCIAL_FIELDS,
  REQUIRED_PRODUCT_FIELDS,
  type ProductSpec,
  type RfqAnalysis,
} from "@/lib/rfq/schema";

export function AnalysisResult({ result }: { result: RfqAnalysis }) {
  const { buyer, commercial, products, missing_info } = result;

  return (
    <div className="space-y-6">
      {/* 기능 1. 문의 내용 AI 분석 */}
      <Card title="2. AI 분석 요약">
        <p className="text-sm leading-relaxed">{result.summary_ko}</p>
        <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-4">
          <Field label="회사" value={buyer.company} />
          <Field label="담당자" value={buyer.contact_name} />
          <Field label="국가" value={buyer.country} />
          <Field label="이메일" value={buyer.email} />
        </dl>
      </Card>

      {/* 기능 2. 제품 사양 자동 추출 */}
      <Card title="3. 추출된 제품 사양 · 거래 조건">
        <div className="space-y-4">
          {products.map((product, i) => (
            <ProductTable key={i} index={i} product={product} />
          ))}
        </div>
        <dl className="mt-5 grid grid-cols-2 gap-x-6 gap-y-2 border-t border-zinc-200 pt-4 text-sm sm:grid-cols-3 dark:border-zinc-800">
          <Field label="납기" value={commercial.delivery} />
          <Field label="인코텀즈" value={commercial.incoterms} />
          <Field label="도착지" value={commercial.destination} />
          <Field label="결제 조건" value={commercial.payment_terms} />
          <Field label="통화" value={commercial.currency} />
          <Field label="목표 단가" value={commercial.target_price} />
        </dl>
      </Card>

      {/* 기능 3. 견적 필수 정보 누락 여부 확인 */}
      <Card
        title="4. 견적 필수 정보 확인"
        badge={
          result.ready_for_quote ? (
            <Badge tone="ok">견적 가능</Badge>
          ) : (
            <Badge tone="warn">추가 확인 필요 {missing_info.length}건</Badge>
          )
        }
      >
        <RequiredChecklist result={result} />
        {missing_info.length > 0 && (
          <ul className="mt-4 space-y-2">
            {missing_info.map((item, i) => (
              <li
                key={i}
                className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm dark:border-amber-900 dark:bg-amber-950/40"
              >
                <p className="font-medium text-amber-900 dark:text-amber-200">{item.label_ko}</p>
                <p className="mt-0.5 text-zinc-600 dark:text-zinc-400">{item.reason_ko}</p>
                <p className="mt-1 italic text-zinc-500">&ldquo;{item.question_en}&rdquo;</p>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* 기능 4. 영문 회신 이메일 자동 생성 */}
      <ReplyEmail
        key={`${result.reply_email.subject}\n${result.reply_email.body}`}
        subject={result.reply_email.subject}
        body={result.reply_email.body}
        isFollowUp={!result.ready_for_quote}
      />
    </div>
  );
}

function RequiredChecklist({ result }: { result: RfqAnalysis }) {
  const rows: { label: string; ok: boolean }[] = [];
  result.products.forEach((product, i) => {
    const prefix = result.products.length > 1 ? `제품 ${i + 1} · ` : "";
    for (const f of REQUIRED_PRODUCT_FIELDS) {
      rows.push({ label: prefix + f.label, ok: Boolean(product[f.key]) });
    }
  });
  for (const f of REQUIRED_COMMERCIAL_FIELDS) {
    rows.push({ label: f.label, ok: Boolean(result.commercial[f.key]) });
  }

  return (
    <ul className="flex flex-wrap gap-2">
      {rows.map((row) => (
        <li
          key={row.label}
          className={`rounded-full px-2.5 py-1 text-xs font-medium ${
            row.ok
              ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"
              : "bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300"
          }`}
        >
          {row.ok ? "✓" : "✕"} {row.label}
        </li>
      ))}
    </ul>
  );
}

function ProductTable({ product, index }: { product: ProductSpec; index: number }) {
  const rows: [string, string | null][] = [
    ["제품명", product.product_name],
    ["종류", product.product_type],
    ["용량", product.capacity],
    ["전압", product.voltage],
    ["주파수", product.frequency],
    ["상", product.phase],
    ["수량", product.quantity],
  ];

  return (
    <div>
      <p className="mb-2 text-xs font-semibold text-zinc-500">제품 {index + 1}</p>
      <table className="w-full text-sm">
        <tbody>
          {rows.map(([label, value]) => (
            <tr key={label} className="border-b border-zinc-100 last:border-0 dark:border-zinc-800">
              <th scope="row" className="w-24 py-1.5 text-left font-normal text-zinc-500">
                {label}
              </th>
              <td className="py-1.5">{value ?? <Missing />}</td>
            </tr>
          ))}
          {product.other_specs.length > 0 && (
            <tr>
              <th scope="row" className="py-1.5 text-left align-top font-normal text-zinc-500">
                기타
              </th>
              <td className="py-1.5">
                <ul className="list-inside list-disc">
                  {product.other_specs.map((spec) => (
                    <li key={spec}>{spec}</li>
                  ))}
                </ul>
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function ReplyEmail({
  subject: initialSubject,
  body: initialBody,
  isFollowUp,
}: {
  subject: string;
  body: string;
  isFollowUp: boolean;
}) {
  const [subject, setSubject] = useState(initialSubject);
  const [body, setBody] = useState(initialBody);
  const [copied, setCopied] = useState(false);

  async function copy() {
    await navigator.clipboard.writeText(`Subject: ${subject}\n\n${body}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <Card
      title={isFollowUp ? "5. 영문 추가 문의 이메일" : "5. 영문 회신 이메일"}
      badge={
        <button
          type="button"
          onClick={copy}
          className="rounded-md border border-zinc-300 px-2.5 py-1 text-xs font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
        >
          {copied ? "복사됨 ✓" : "복사"}
        </button>
      }
    >
      <label className="block text-xs text-zinc-500" htmlFor="email-subject">
        Subject
      </label>
      <input
        id="email-subject"
        value={subject}
        onChange={(e) => setSubject(e.target.value)}
        className="mt-1 w-full rounded-md border border-zinc-300 bg-transparent px-3 py-2 text-sm dark:border-zinc-700"
      />
      <label className="mt-3 block text-xs text-zinc-500" htmlFor="email-body">
        Body <span className="text-zinc-400">(직접 수정 가능)</span>
      </label>
      <textarea
        id="email-body"
        value={body}
        onChange={(e) => setBody(e.target.value)}
        rows={16}
        className="mt-1 w-full resize-y rounded-md border border-zinc-300 bg-transparent p-3 text-sm leading-relaxed dark:border-zinc-700"
      />
    </Card>
  );
}

function Card({ title, badge, children }: { title: string; badge?: ReactNode; children: ReactNode }) {
  return (
    <div className="rounded-lg border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
      <div className="mb-4 flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">{title}</h2>
        {badge}
      </div>
      {children}
    </div>
  );
}

function Field({ label, value }: { label: string; value: string | null }) {
  return (
    <div>
      <dt className="text-xs text-zinc-500">{label}</dt>
      <dd className="mt-0.5 break-words">{value ?? <Missing />}</dd>
    </div>
  );
}

function Missing() {
  return <span className="text-zinc-400">—</span>;
}

function Badge({ tone, children }: { tone: "ok" | "warn"; children: ReactNode }) {
  const styles =
    tone === "ok"
      ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200"
      : "bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200";
  return <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${styles}`}>{children}</span>;
}
