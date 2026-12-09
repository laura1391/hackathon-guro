import "server-only";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { callClaude } from "./claude";
import { listOpenItems, ReplyEmailSchema, type ReplyEmail, type RfqAnalysis } from "./schema";

const SYSTEM_PROMPT = `당신은 배전용 변압기 제조사의 해외영업 담당자를 돕는 어시스턴트입니다.
바이어 문의 원문과, 담당자가 검토·수정한 사양 정리를 받아 바이어에게 보낼 영문 회신 이메일을 작성합니다.

## 작성 규칙
- 정중하고 간결한 비즈니스 영어로 씁니다.
- "확인이 필요한 항목"이 있으면 추가 문의 이메일로 씁니다:
  문의에 감사 → 이해한 요구사항을 짧게 확인 → 확인이 필요한 항목을 번호 목록으로 구체적으로 질문
  (모호/충돌 항목은 어떤 점이 불명확한지 밝히고, 가능하면 선택지를 제시) → 회신 받는 대로 견적 송부 예정.
- 확인이 필요한 항목이 없으면: 문의에 감사 → 이해한 요구사항 확인 → 견적서를 곧 송부하겠다는 안내.
- 사양 확인 부분에는 담당자가 정리한 사양 값을 사용합니다 (원문보다 우선).
- 바이어 이름을 알면 "Dear Mr./Ms. 성,"으로, 모르면 "Dear Sir or Madam,"으로 시작합니다.
- 서명은 "[Your Name]\\n[Company Name]" 자리표시자로 남깁니다.
- 가격·납기를 임의로 약속하지 않습니다.`;

export async function generateReplyEmail(inquiry: string, spec: RfqAnalysis): Promise<ReplyEmail> {
  const openItems = listOpenItems(spec);
  const openText =
    openItems.length === 0
      ? "(없음)"
      : openItems
          .map(
            (item, i) =>
              `${i + 1}. [${item.scope}] ${item.label} — ${
                item.status === "missing" ? "정보 없음" : `확인 필요: ${item.note ?? "값이 모호함"}`
              }`,
          )
          .join("\n");

  return callClaude({
    system: SYSTEM_PROMPT,
    format: betaZodOutputFormat(ReplyEmailSchema),
    userContent: `<inquiry>
${inquiry}
</inquiry>

<reviewed_spec>
${JSON.stringify(spec, null, 2)}
</reviewed_spec>

<open_items>
${openText}
</open_items>

위 내용을 바탕으로 영문 회신 이메일을 작성해 주세요.`,
  });
}
