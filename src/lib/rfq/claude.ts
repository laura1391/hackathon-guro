import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import type { AutoParseableBetaOutputFormat } from "@anthropic-ai/sdk/lib/beta-parser";
import type { BetaContentBlockParam } from "@anthropic-ai/sdk/resources/beta/messages/messages";

const MODEL = "claude-opus-5-5";

export class AiError extends Error {}

let client: Anthropic | undefined;
function getClient() {
  // ANTHROPIC_API_KEY 환경변수(또는 로컬의 `ant auth login` 프로필)를 사용
  client ??= new Anthropic();
  return client;
}

/** 구조화 출력으로 Claude를 한 번 호출하고, 스키마에 맞게 파싱된 결과를 돌려준다. */
export async function callClaude<T>({
  system,
  format,
  userContent,
}: {
  system: string;
  format: AutoParseableBetaOutputFormat<T>;
  /** 텍스트, 또는 PDF 문서 블록 등을 포함한 콘텐츠 블록 목록 */
  userContent: string | BetaContentBlockParam[];
}): Promise<T> {
  const response = await getClient().beta.messages.parse({
    model: MODEL,
    max_tokens: 16000,
    betas: ["server-side-fallback-2026-07-01"],
    // 안전 분류기가 요청을 거절하면 서버에서 대체 모델로 자동 재시도
    fallbacks: "default",
    output_config: { effort: "medium", format },
    system,
    messages: [{ role: "user", content: userContent }],
  });

  if (response.stop_reason === "refusal") {
    throw new AiError("AI가 이 요청의 처리를 거절했습니다. 입력 내용을 확인해 주세요.");
  }
  if (response.stop_reason === "max_tokens") {
    throw new AiError("내용이 너무 길어 AI 응답이 중간에 끊겼습니다.");
  }
  if (!response.parsed_output) {
    throw new AiError("AI 응답을 해석하지 못했습니다. 다시 시도해 주세요.");
  }
  return response.parsed_output as T;
}

/** API 키가 없거나 잘못되어 AI를 쓸 수 없는 경우인지 */
export function isCredentialError(error: unknown): boolean {
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
    return true;
  }
  return (
    !(error instanceof Anthropic.APIError) &&
    error instanceof Error &&
    /api key|apikey|credentials|authentication/i.test(error.message)
  );
}

export function toUserMessage(error: unknown): string {
  if (error instanceof AiError) return error.message;
  if (error instanceof Anthropic.AuthenticationError) {
    return "AI API 키가 올바르지 않습니다. ANTHROPIC_API_KEY 설정을 확인해 주세요.";
  }
  if (error instanceof Anthropic.RateLimitError) {
    return "AI 요청이 많아 잠시 제한되었습니다. 잠시 후 다시 시도해 주세요.";
  }
  if (error instanceof Anthropic.APIError) {
    console.error("Claude API error", error.status, error.message);
    return `AI 호출 중 오류가 발생했습니다 (${error.status ?? "network"}). 잠시 후 다시 시도해 주세요.`;
  }
  if (error instanceof Error && /api key|credentials|authentication/i.test(error.message)) {
    return "AI API 키가 설정되지 않았습니다. ANTHROPIC_API_KEY 환경변수를 설정해 주세요.";
  }
  console.error(error);
  return "알 수 없는 오류가 발생했습니다. 다시 시도해 주세요.";
}
