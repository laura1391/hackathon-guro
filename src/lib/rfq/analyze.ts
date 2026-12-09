import "server-only";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { callClaude } from "./claude";
import { COMMERCIAL_FIELDS, PRODUCT_FIELDS, RfqAnalysisSchema, type RfqAnalysis } from "./schema";

const fieldGuide = [
  "제품별 항목:",
  ...PRODUCT_FIELDS.map((f) => `- ${f.key}: ${f.label} (${f.hint})`),
  "거래 조건 항목:",
  ...COMMERCIAL_FIELDS.map((f) => `- ${f.key}: ${f.label} (${f.hint})`),
].join("\n");

const SYSTEM_PROMPT = `당신은 배전용 변압기(Pad-mounted, Pole-mounted, Control Transformer 등) 제조사의 해외영업 어시스턴트입니다.
해외 바이어의 이메일/RFQ를 읽고 견적에 필요한 사양과 거래 조건을 정리합니다.

## 추출할 항목
${fieldGuide}

## 규칙
- 문의에 명시된 정보만 추출합니다. 업계 관행이나 다른 항목에서 추정한 값으로 채우지 않습니다.
  예: 냉각 방식이 없으면 Pad-mounted라도 ONAN으로 채우지 말고 missing으로 둡니다.
- 각 항목의 status:
  - provided: 문의에 명확히 있음. value는 원문 표현을 살려 단위까지 적습니다 (예: "480Y/277 V").
  - missing: 문의에 없음. value는 null.
  - unclear: 값이 모호하거나(예: "around 300kVA", "copper or aluminum"), 서로 충돌하거나(예: 본문과 표의 수량이 다름),
    단위가 없어 해석이 갈리는 경우. value에는 읽힌 그대로를 적고, note에 무엇을 확인해야 하는지 한국어로 씁니다.
- 제품이 여러 개면 products에 제품별로 나눕니다. 결제 조건·인코텀즈·납기처럼 모든 제품에 공통인 조건은 commercial에 넣습니다.
- 제품 언급이 전혀 없으면 모든 항목이 missing인 제품 하나를 넣습니다.
- summary_ko는 한국어로, 나머지 value는 원문 언어 그대로 씁니다.`;

export async function analyzeRfq(inquiry: string): Promise<RfqAnalysis> {
  return callClaude({
    system: SYSTEM_PROMPT,
    format: betaZodOutputFormat(RfqAnalysisSchema),
    userContent: `다음 바이어 문의를 분석해 주세요.\n\n<inquiry>\n${inquiry}\n</inquiry>`,
  });
}
