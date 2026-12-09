"use client";

import { useState, useTransition } from "react";
import { createReplyEmail } from "@/app/actions";
import {
  EMAIL_TYPES,
  listOpenItems,
  type EmailType,
  type QuoteSummary,
  type ReplyEmail,
  type RfqAnalysis,
} from "@/lib/rfq/schema";
import { Badge, Button, Card, ErrorMessage, inputClass } from "@/components/ui";

const NOTE_PLACEHOLDER: Record<EmailType, string> = {
  ack: "예: 견적은 3영업일 내 송부 예정",
  missing: "예: 도면이 있으면 함께 보내 달라고 요청",
  price_delivery: "예: 납기는 발주 후 10~12주, 가격은 동 시세 변동 시 조정될 수 있음",
  quote_attached: "예: 첨부 견적은 FOB Busan 기준이며 CIF 견적도 요청 시 제공 가능",
  general: "전달할 내용을 한국어나 영어로 적어 주세요. 예: 다음 주 화요일 화상회의 가능 여부 문의",
};

export function EmailStep({
  inquiry,
  spec,
  email,
  isDemo,
  emailType,
  quote,
  onEmailTypeChange,
  onEmailChange,
  onBack,
  onNext,
}: {
  inquiry: string;
  spec: RfqAnalysis;
  email: ReplyEmail | null;
  isDemo: boolean;
  emailType: EmailType;
  /** 5단계에서 승인된 견적 요약 (승인 전에는 null) */
  quote: QuoteSummary | null;
  onEmailTypeChange: (type: EmailType) => void;
  /** demo: AI 대신 템플릿으로 작성된 이메일인지 (사용자 수정 시에는 지정하지 않음) */
  onEmailChange: (email: ReplyEmail, demo?: boolean) => void;
  onBack: () => void;
  onNext: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [note, setNote] = useState("");
  const openItems = listOpenItems(spec);
  const current = EMAIL_TYPES.find((t) => t.key === emailType)!;
  const blocked = current.needsQuote && !quote;

  function generate() {
    setError(null);
    startTransition(async () => {
      const result = await createReplyEmail(inquiry, spec, { type: emailType, note, quote: current.needsQuote ? quote : null });
      if (result.ok) onEmailChange(result.data, result.demo);
      else setError(result.message);
    });
  }

  async function copy() {
    if (!email) return;
    await navigator.clipboard.writeText(`Subject: ${email.subject}\n\n${email.body}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div className="space-y-6">
      <Card
        title="영문 회신 · 추가 문의 이메일"
        description="보낼 이메일 종류를 고르고, 꼭 넣을 내용이 있으면 메모에 적으세요. 초안만 만들며 발송은 하지 않습니다."
        actions={
          openItems.length > 0 ? (
            <Badge tone="missing">확인 필요 {openItems.length}건</Badge>
          ) : (
            <Badge tone="ok">견적 가능</Badge>
          )
        }
      >
        <fieldset>
          <legend className="sr-only">이메일 종류</legend>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
            {EMAIL_TYPES.map((t) => {
              const disabled = t.needsQuote && !quote;
              const active = t.key === emailType;
              return (
                <label
                  key={t.key}
                  className={`flex cursor-pointer flex-col rounded-md border p-3 text-sm transition-colors ${
                    active
                      ? "border-blue-600 bg-blue-50 dark:bg-blue-950/40"
                      : "border-zinc-200 hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-800"
                  } ${disabled ? "opacity-50" : ""}`}
                >
                  <span className="flex items-center gap-2 font-medium">
                    <input
                      type="radio"
                      name="email-type"
                      value={t.key}
                      checked={active}
                      onChange={() => onEmailTypeChange(t.key)}
                    />
                    {t.label}
                  </span>
                  <span className="mt-1 text-xs text-zinc-500">
                    {disabled ? "5단계에서 견적 금액을 승인하면 사용할 수 있습니다" : t.hint}
                  </span>
                </label>
              );
            })}
          </div>
        </fieldset>

        {current.key === "missing" && openItems.length === 0 && (
          <p className="mt-3 text-xs text-zinc-500">현재 확인이 필요한 항목이 없습니다. 묻고 싶은 내용을 메모에 적으세요.</p>
        )}
        {quote && current.needsQuote && (
          <p className="mt-3 text-xs text-zinc-500">
            승인된 견적 {quote.quoteNo} · 총액 {quote.currency} {quote.total.toLocaleString("en-US")} · {quote.incoterms || "인코텀즈 미정"}
            {!quote.delivery && " · 납기 정보가 없어 자리표시자로 남깁니다 (메모에 적으면 반영)"}
          </p>
        )}

        <label className="mt-4 block text-xs text-zinc-500">
          담당자 메모 {current.key === "general" ? "(필수)" : "(선택)"}
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={2}
            placeholder={NOTE_PLACEHOLDER[emailType]}
            className={`${inputClass} mt-1`}
          />
        </label>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button variant="primary" onClick={generate} disabled={pending || blocked}>
            {pending ? "AI가 이메일을 작성 중입니다…" : email ? `'${current.label}' 다시 작성` : `'${current.label}' 작성`}
          </Button>
          {email && isDemo && <Badge tone="info">데모 결과 (AI 대신 문장 틀로 작성)</Badge>}
        </div>
        {error && (
          <div className="mt-3">
            <ErrorMessage>{error}</ErrorMessage>
          </div>
        )}
      </Card>

      {email && (
        <Card
          title="이메일 초안"
          description="내용을 직접 고친 뒤 복사해 메일 프로그램에서 보내세요."
          actions={
            <Button size="sm" onClick={copy}>
              {copied ? "복사됨 ✓" : "제목 + 본문 복사"}
            </Button>
          }
        >
          <div className="space-y-3">
            <label className="block text-xs text-zinc-500">
              Subject
              <input
                value={email.subject}
                onChange={(e) => onEmailChange({ ...email, subject: e.target.value })}
                className={`${inputClass} mt-1`}
              />
            </label>
            <label className="block text-xs text-zinc-500">
              Body
              <textarea
                value={email.body}
                onChange={(e) => onEmailChange({ ...email, body: e.target.value })}
                rows={18}
                className={`${inputClass} mt-1 leading-relaxed`}
              />
            </label>
          </div>
        </Card>
      )}

      <div className="flex flex-wrap justify-between gap-2">
        <Button onClick={onBack}>← AI 분석 결과</Button>
        <Button variant="primary" onClick={onNext}>
          다음: 원가표 불러오기 →
        </Button>
      </div>
    </div>
  );
}
