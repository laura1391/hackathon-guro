import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import {
  REQUIRED_COMMERCIAL_FIELDS,
  REQUIRED_PRODUCT_FIELDS,
  RfqAnalysisSchema,
  type RfqAnalysis,
} from "./schema";

const MODEL = "claude-opus-5-5";

const requiredList = [
  ...REQUIRED_PRODUCT_FIELDS.map((f) => `- 제품별 ${f.label} (${f.key})`),
  ...REQUIRED_COMMERCIAL_FIELDS.map((f) => `- ${f.label} (${f.key})`),
].join("\n");

const SYSTEM_PROMPT = `당신은 변압기·코일 등 전기 부품 제조사의 해외영업 어시스턴트입니다.
해외 바이어의 이메일/RFQ를 읽고 견적 준비에 필요한 정보를 정리합니다.

## 추출 규칙
- 문의에 명시된 정보만 추출합니다. 추측하거나 일반적인 값으로 채우지 말고, 없으면 null로 둡니다.
- 제품이 여러 개면 products에 제품별로 나눠 담습니다. 제품 언급이 전혀 없으면 빈 항목 하나를 넣습니다.
- 단위는 원문 그대로 유지합니다 (예: "3 kVA", "IN 230V / OUT 24V").

## 견적 필수 정보
아래 항목이 없거나 모호하면 missing_info에 넣습니다 (제품이 여러 개면 제품별로 확인):
${requiredList}
필수가 아니어도 견적 금액에 영향을 주는 모호한 점(예: 단상/3상 불명확, 인증 요구 여부)이 있으면 함께 넣어도 됩니다.
필수 항목이 모두 있으면 ready_for_quote를 true로 합니다.

## 회신 이메일 (reply_email)
- 바이어에게 보낼 정중하고 간결한 비즈니스 영어로 작성합니다.
- ready_for_quote가 false면: 문의에 감사 → 이해한 요구사항을 짧게 확인 → 누락 정보를 번호 목록으로 질문 → 회신 받는 대로 견적 송부 예정.
- ready_for_quote가 true면: 문의에 감사 → 이해한 요구사항 확인 → 견적서를 곧 송부하겠다는 안내.
- 바이어 이름을 알면 "Dear Mr./Ms. 성" 형식으로, 모르면 "Dear Sir or Madam,"으로 시작합니다.
- 서명은 "[Your Name]\\n[Company Name]" 자리표시자로 남깁니다. 가격·납기를 임의로 약속하지 않습니다.

summary_ko, label_ko, reason_ko는 한국어로, question_en과 reply_email은 영어로 작성합니다.`;

export class RfqAnalysisError extends Error {}

let client: Anthropic | undefined;
function getClient() {
  // ANTHROPIC_API_KEY 환경변수(또는 로컬의 `ant auth login` 프로필)를 사용
  client ??= new Anthropic();
  return client;
}

export async function analyzeRfq(inquiry: string): Promise<RfqAnalysis> {
  const response = await getClient().beta.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    // 안전 분류기가 요청을 거절하면 서버에서 대체 모델로 자동 재시도
    fallbacks: "default",
    output_config: {
      effort: "medium",
      format: betaZodOutputFormat(RfqAnalysisSchema),
    },
    system: SYSTEM_PROMPT,
    messages: [
      {
        role: "user",
        content: `다음 바이어 문의를 분석해 주세요.\n\n<inquiry>\n${inquiry}\n</inquiry>`,
      },
    ],
  });

  if (response.stop_reason === "refusal") {
    throw new RfqAnalysisError("AI가 이 문의의 분석을 거절했습니다. 내용을 확인해 주세요.");
  }
  if (response.stop_reason === "max_tokens") {
    throw new RfqAnalysisError("문의 내용이 너무 길어 분석이 중간에 끊겼습니다.");
  }
  if (!response.parsed_output) {
    throw new RfqAnalysisError("AI 응답을 해석하지 못했습니다. 다시 시도해 주세요.");
  }
  return response.parsed_output;
}
