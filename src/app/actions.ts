"use server";

import { z } from "zod";
import { analyzeRfq } from "@/lib/rfq/analyze";
import { isCredentialError, toUserMessage } from "@/lib/rfq/claude";
import { findDemoAnalysis } from "@/lib/rfq/demo";
import { generateReplyEmail } from "@/lib/rfq/email";
import { buildTemplateEmail } from "@/lib/rfq/email-template";
import { MAX_PDF_BYTES, MAX_PDF_FILES } from "@/lib/rfq/limits";
import {
  EMAIL_TYPES,
  EmailRequestSchema,
  RfqAnalysisSchema,
  type EmailRequest,
  type ReplyEmail,
  type RfqAnalysis,
} from "@/lib/rfq/schema";

/** demo: AI API 키가 없어 미리 저장된 결과/템플릿으로 대신한 경우 true */
type Result<T> = { ok: true; data: T; demo: boolean } | { ok: false; message: string };

const MAX_INQUIRY_LENGTH = 20000;

const PdfSchema = z.object({
  name: z.string().trim().min(1).max(200),
  // base64 — 4바이트당 3바이트
  data: z
    .string()
    .max(Math.ceil(MAX_PDF_BYTES / 3) * 4 + 4)
    .regex(/^[A-Za-z0-9+/]+={0,2}$/),
});

function validateInquiry(raw: string, hasAttachment: boolean): string | null {
  const inquiry = raw.trim();
  if (!inquiry && !hasAttachment) return "바이어 문의 내용을 입력하거나 파일을 첨부해 주세요.";
  if (inquiry.length > MAX_INQUIRY_LENGTH) {
    return `문의 내용은 ${MAX_INQUIRY_LENGTH.toLocaleString()}자 이하로 입력해 주세요.`;
  }
  return null;
}

/** 기능 1~3: 문의(본문 + 첨부 RFQ PDF) 분석 · 사양 추출 · 누락/확인 필요 판정 */
export async function analyzeInquiry(
  inquiry: string,
  pdfs: { name: string; data: string }[] = [],
): Promise<Result<RfqAnalysis>> {
  const files = z.array(PdfSchema).max(MAX_PDF_FILES).safeParse(pdfs);
  if (!files.success) return { ok: false, message: "첨부 파일 형식이나 크기가 올바르지 않습니다." };
  const totalBytes = files.data.reduce((sum, f) => sum + (f.data.length * 3) / 4, 0);
  if (totalBytes > MAX_PDF_BYTES) {
    return { ok: false, message: `첨부 PDF는 합계 ${MAX_PDF_BYTES / 1024 / 1024}MB 이하로 올려 주세요.` };
  }
  // PDF 파일 시그니처(%PDF) 확인
  if (files.data.some((f) => !f.data.startsWith("JVBER"))) {
    return { ok: false, message: "PDF 파일만 첨부할 수 있습니다." };
  }

  const invalid = validateInquiry(inquiry, files.data.length > 0);
  if (invalid) return { ok: false, message: invalid };
  try {
    return { ok: true, data: await analyzeRfq(inquiry.trim(), files.data), demo: false };
  } catch (error) {
    if (isCredentialError(error)) {
      // 데모 모드: 샘플 문의는 저장된 분석 결과로 대신 보여준다
      const demo = files.data.length === 0 ? findDemoAnalysis(inquiry) : null;
      if (demo) return { ok: true, data: demo, demo: true };
      return {
        ok: false,
        message:
          "AI API 키가 설정되지 않았거나 올바르지 않아 새 문의·첨부 파일은 분석할 수 없습니다. 샘플 문의(위 버튼)는 데모 결과로 확인할 수 있습니다.",
      };
    }
    return { ok: false, message: toUserMessage(error) };
  }
}

/** 기능 4: 사용자가 검토한 사양 기준으로 종류별 영문 이메일 초안 생성 (발송은 하지 않음) */
export async function createReplyEmail(
  inquiry: string,
  spec: RfqAnalysis,
  request: EmailRequest,
): Promise<Result<ReplyEmail>> {
  if (inquiry.length > MAX_INQUIRY_LENGTH) return { ok: false, message: "문의 내용이 너무 깁니다." };
  const parsed = RfqAnalysisSchema.safeParse(spec);
  if (!parsed.success) return { ok: false, message: "사양 데이터 형식이 올바르지 않습니다." };
  const req = EmailRequestSchema.safeParse(request);
  if (!req.success) return { ok: false, message: "이메일 요청 형식이 올바르지 않습니다." };
  const type = EMAIL_TYPES.find((t) => t.key === req.data.type)!;
  if (type.needsQuote && !req.data.quote) {
    return { ok: false, message: `'${type.label}' 이메일은 4단계에서 견적 금액을 승인한 뒤 작성할 수 있습니다.` };
  }
  if (req.data.type === "general" && !req.data.note.trim()) {
    return { ok: false, message: "일반 회신은 메모에 전달할 내용을 적어 주세요." };
  }
  try {
    return { ok: true, data: await generateReplyEmail(inquiry.trim(), parsed.data, req.data), demo: false };
  } catch (error) {
    if (isCredentialError(error)) {
      // 데모 모드: 정해진 문장 틀로 이메일 작성
      return { ok: true, data: buildTemplateEmail(parsed.data, req.data), demo: true };
    }
    return { ok: false, message: toUserMessage(error) };
  }
}
