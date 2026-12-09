"use server";

import { analyzeRfq } from "@/lib/rfq/analyze";
import { isCredentialError, toUserMessage } from "@/lib/rfq/claude";
import { findDemoAnalysis } from "@/lib/rfq/demo";
import { generateReplyEmail } from "@/lib/rfq/email";
import { buildTemplateEmail } from "@/lib/rfq/email-template";
import { RfqAnalysisSchema, type ReplyEmail, type RfqAnalysis } from "@/lib/rfq/schema";

/** demo: AI API 키가 없어 미리 저장된 결과/템플릿으로 대신한 경우 true */
type Result<T> = { ok: true; data: T; demo: boolean } | { ok: false; message: string };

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
    return { ok: true, data: await analyzeRfq(inquiry.trim()), demo: false };
  } catch (error) {
    if (isCredentialError(error)) {
      // 데모 모드: 샘플 문의는 저장된 분석 결과로 대신 보여준다
      const demo = findDemoAnalysis(inquiry);
      if (demo) return { ok: true, data: demo, demo: true };
      return {
        ok: false,
        message:
          "AI API 키가 설정되지 않았거나 올바르지 않아 새 문의는 분석할 수 없습니다. 샘플 문의(위 버튼)는 데모 결과로 확인할 수 있습니다.",
      };
    }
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
    return { ok: true, data: await generateReplyEmail(inquiry.trim(), parsed.data), demo: false };
  } catch (error) {
    if (isCredentialError(error)) {
      // 데모 모드: 정해진 문장 틀로 이메일 작성
      return { ok: true, data: buildTemplateEmail(parsed.data), demo: true };
    }
    return { ok: false, message: toUserMessage(error) };
  }
}
