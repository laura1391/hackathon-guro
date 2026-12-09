"use client";

import { useState, useTransition } from "react";
import { createReplyEmail } from "@/app/actions";
import { listOpenItems, type ReplyEmail, type RfqAnalysis } from "@/lib/rfq/schema";
import { Badge, Button, Card, ErrorMessage, inputClass } from "@/components/ui";

export function EmailStep({
  inquiry,
  spec,
  email,
  isDemo,
  onEmailChange,
  onBack,
  onNext,
}: {
  inquiry: string;
  spec: RfqAnalysis;
  email: ReplyEmail | null;
  isDemo: boolean;
  /** demo: AI 대신 템플릿으로 작성된 이메일인지 (사용자 수정 시에는 지정하지 않음) */
  onEmailChange: (email: ReplyEmail, demo?: boolean) => void;
  onBack: () => void;
  onNext: () => void;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const openItems = listOpenItems(spec);
  const isFollowUp = openItems.length > 0;

  function generate() {
    setError(null);
    startTransition(async () => {
      const result = await createReplyEmail(inquiry, spec);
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
        title={isFollowUp ? "2. 영문 추가 문의 이메일" : "2. 영문 회신 이메일"}
        description={
          isFollowUp
            ? `확인이 필요한 ${openItems.length}개 항목을 바이어에게 묻는 이메일을 만듭니다.`
            : "필수 정보가 모두 있어, 문의 접수 확인 및 견적 송부 안내 이메일을 만듭니다."
        }
        actions={
          <>
            {isDemo && email && <Badge tone="info">데모 결과</Badge>}
            {isFollowUp ? (
              <Badge tone="missing">확인 필요 {openItems.length}건</Badge>
            ) : (
              <Badge tone="ok">견적 가능</Badge>
            )}
            {email && (
              <Button size="sm" onClick={copy}>
                {copied ? "복사됨 ✓" : "복사"}
              </Button>
            )}
          </>
        }
      >
        {!email ? (
          <div className="flex flex-col items-start gap-3">
            <p className="text-sm text-zinc-600 dark:text-zinc-400">
              1단계에서 검토·수정한 사양을 기준으로 이메일을 작성합니다.
            </p>
            <Button variant="primary" onClick={generate} disabled={pending}>
              {pending ? "AI가 이메일을 작성 중입니다…" : "AI로 이메일 생성"}
            </Button>
          </div>
        ) : (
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
              Body <span className="text-zinc-400">(직접 수정 가능)</span>
              <textarea
                value={email.body}
                onChange={(e) => onEmailChange({ ...email, body: e.target.value })}
                rows={18}
                className={`${inputClass} mt-1 leading-relaxed`}
              />
            </label>
            <Button size="sm" onClick={generate} disabled={pending}>
              {pending ? "다시 작성 중…" : "현재 사양 기준으로 다시 생성"}
            </Button>
          </div>
        )}
        {error && (
          <div className="mt-3">
            <ErrorMessage>{error}</ErrorMessage>
          </div>
        )}
      </Card>

      <div className="flex flex-wrap justify-between gap-2">
        <Button onClick={onBack}>← 사양 확인</Button>
        <Button variant="primary" onClick={onNext}>
          다음: 원가 계산
        </Button>
      </div>
    </div>
  );
}
