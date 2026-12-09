import "server-only";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { callClaude } from "./claude";
import {
  EMAIL_TYPES,
  listOpenItems,
  ReplyEmailSchema,
  type EmailRequest,
  type EmailType,
  type ReplyEmail,
  type RfqAnalysis,
} from "./schema";

const SYSTEM_PROMPT = `당신은 배전용 변압기 제조사의 해외영업 담당자를 돕는 어시스턴트입니다.
바이어 문의 원문과 담당자가 검토·수정한 사양 정리, 이메일 종류와 담당자 메모를 받아 바이어에게 보낼 영문 이메일 초안을 작성합니다.
초안은 담당자가 검토한 뒤 직접 발송합니다.

## 공통 규칙
- 정중하고 자연스러운 비즈니스 영어로, 간결하게 씁니다. 제목(subject)도 이메일 종류에 맞게 작성합니다.
- 사양은 담당자가 정리한 값을 사용합니다 (원문보다 우선).
- 바이어 이름을 알면 "Dear Mr./Ms. 성,"으로, 모르면 "Dear Sir or Madam,"으로 시작합니다.
- 서명은 "[Your Name]\\n[Company Name]" 자리표시자로 남깁니다.
- 가격·납기·수량 등 숫자는 <approved_quote>와 <staff_note>에 있는 값만 씁니다. 없는 값은 지어내지 말고
  "[lead time to be confirmed]"처럼 대괄호 자리표시자로 남깁니다.
- 담당자 메모(<staff_note>)의 내용은 반드시 반영합니다.

## 이메일 종류별 구성
- ack (견적 문의 접수 회신): 문의 감사 → 이해한 요구사항 요약 → 견적을 준비해 곧 송부하겠다는 안내.
  확인 필요 항목이 있으면 마지막에 짧게 "견적 전 확인이 필요할 수 있다"고만 언급합니다.
- missing (누락 사양 추가 문의): 문의 감사 → 이해한 요구사항 짧게 확인 → <open_items>를 번호 목록으로 구체적으로 질문
  (모호·충돌 항목은 무엇이 불명확한지 밝히고, 가능하면 선택지 제시) → 회신 받는 대로 견적 송부 예정.
- price_delivery (가격·납기 확인 회신): 품목별 단가·수량·금액과 총액(통화·인코텀즈 명시), 결제 조건, 납기,
  견적 유효기간을 안내하고 진행 의사를 묻습니다. 품목이 여럿이면 목록으로 정리합니다.
- quote_attached (견적서 첨부 안내): 견적서 PDF(파일명 명시)를 첨부했다고 알리고 견적번호, 총액, 인코텀즈,
  결제 조건, 납기, 유효기간을 짧게 요약 → 질문이 있으면 연락 달라는 맺음말.
- general (일반 회신): <staff_note>의 의도대로 작성합니다. 필요한 경우에만 사양을 언급합니다.`;

function openItemsText(spec: RfqAnalysis): string {
  const items = listOpenItems(spec);
  if (items.length === 0) return "(없음)";
  return items
    .map(
      (item, i) =>
        `${i + 1}. [${item.scope}] ${item.label} — ${
          item.status === "missing" ? "정보 없음" : `확인 필요: ${item.note ?? "값이 모호함"}`
        }`,
    )
    .join("\n");
}

const typeLabel = (type: EmailType) => EMAIL_TYPES.find((t) => t.key === type)!;

export async function generateReplyEmail(inquiry: string, spec: RfqAnalysis, req: EmailRequest): Promise<ReplyEmail> {
  const t = typeLabel(req.type);
  return callClaude({
    system: SYSTEM_PROMPT,
    format: betaZodOutputFormat(ReplyEmailSchema),
    userContent: `<email_type>
${req.type} — ${t.label} (${t.hint})
</email_type>

<inquiry>
${inquiry || "(문의 원문 없음 — 첨부 파일에서 분석한 사양만 있음)"}
</inquiry>

<reviewed_spec>
${JSON.stringify(spec, null, 2)}
</reviewed_spec>

<open_items>
${openItemsText(spec)}
</open_items>

<approved_quote>
${req.quote ? JSON.stringify(req.quote, null, 2) : "(승인된 견적 없음 — 가격을 언급하지 마세요)"}
</approved_quote>

<staff_note>
${req.note.trim() || "(없음)"}
</staff_note>

위 내용으로 '${t.label}' 영문 이메일 초안을 작성해 주세요.`,
  });
}
