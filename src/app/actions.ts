"use server";

import { analyzeRfq } from "@/lib/rfq/analyze";
import { toUserMessage } from "@/lib/rfq/claude";
import { generateReplyEmail } from "@/lib/rfq/email";
import { RfqAnalysisSchema, type ReplyEmail, type RfqAnalysis } from "@/lib/rfq/schema";

type Result<T> = { ok: true; data: T } | { ok: false; message: string };

const MAX_INQUIRY_LENGTH = 20000;

function validateInquiry(raw: string): string | null {
  const inquiry = raw.trim();
  if (!inquiry) return "바이어 문의 내용을 입력해 주세요.";
  if (inquiry.length > MAX_INQUIRY_LENGTH) {
    return `문의 내용은 ${MAX_INQUIRY_LENGTH.toLocaleString()}자 이하로 입력해 주세요.`;
  }
  return null;
}

/** 기능 1~3: 문의 분석 · 사양 추출 · 누락/확인 필요 판정 */
export async function analyzeInquiry(inquiry: string): Promise<Result<RfqAnalysis>> {
  const invalid = validateInquiry(inquiry);
  if (invalid) return { ok: false, message: invalid };
  try {
    return { ok: true, data: await analyzeRfq(inquiry.trim()) };
  } catch (error) {
    return { ok: false, message: toUserMessage(error) };
  }
}

/** 기능 4: 사용자가 검토한 사양 기준으로 영문 회신/추가 문의 이메일 생성 */
export async function createReplyEmail(
  inquiry: string,
  spec: RfqAnalysis,
): Promise<Result<ReplyEmail>> {
  const invalid = validateInquiry(inquiry);
  if (invalid) return { ok: false, message: invalid };
  const parsed = RfqAnalysisSchema.safeParse(spec);
  if (!parsed.success) return { ok: false, message: "사양 데이터 형식이 올바르지 않습니다." };
  try {
    return { ok: true, data: await generateReplyEmail(inquiry.trim(), parsed.data) };
  } catch (error) {
    return { ok: false, message: toUserMessage(error) };
  }
}
