"use server";

import Anthropic from "@anthropic-ai/sdk";
import { analyzeRfq, RfqAnalysisError } from "@/lib/rfq/analyze";
import type { RfqAnalysis } from "@/lib/rfq/schema";

export type AnalyzeState =
  | { status: "idle" }
  | { status: "success"; inquiry: string; result: RfqAnalysis }
  | { status: "error"; inquiry: string; message: string };

const MAX_INQUIRY_LENGTH = 20000;

export async function analyzeInquiry(
  _prev: AnalyzeState,
  formData: FormData,
): Promise<AnalyzeState> {
  const inquiry = String(formData.get("inquiry") ?? "").trim();

  if (!inquiry) {
    return { status: "error", inquiry, message: "바이어 문의 내용을 입력해 주세요." };
  }
  if (inquiry.length > MAX_INQUIRY_LENGTH) {
    return {
      status: "error",
      inquiry,
      message: `문의 내용은 ${MAX_INQUIRY_LENGTH.toLocaleString()}자 이하로 입력해 주세요.`,
    };
  }

  try {
    const result = await analyzeRfq(inquiry);
    return { status: "success", inquiry, result };
  } catch (error) {
    return { status: "error", inquiry, message: toUserMessage(error) };
  }
}

function toUserMessage(error: unknown): string {
  if (error instanceof RfqAnalysisError) return error.message;
  if (error instanceof Anthropic.AuthenticationError) {
    return "AI API 키가 올바르지 않습니다. ANTHROPIC_API_KEY 설정을 확인해 주세요.";
  }
  if (error instanceof Anthropic.RateLimitError) {
    return "AI 요청이 많아 잠시 제한되었습니다. 잠시 후 다시 시도해 주세요.";
  }
  if (error instanceof Anthropic.APIError) {
    console.error("Claude API error", error.status, error.message);
    return `AI 분석 중 오류가 발생했습니다 (${error.status ?? "network"}). 잠시 후 다시 시도해 주세요.`;
  }
  if (error instanceof Error && /api key|credentials|authentication/i.test(error.message)) {
    return "AI API 키가 설정되지 않았습니다. ANTHROPIC_API_KEY 환경변수를 설정해 주세요.";
  }
  console.error(error);
  return "알 수 없는 오류가 발생했습니다. 다시 시도해 주세요.";
}
