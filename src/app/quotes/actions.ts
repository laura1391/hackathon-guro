"use server";

import { z } from "zod";
import { QuoteSnapshotSchema, type QuoteListItem, type QuoteRecord, type QuoteSnapshot } from "@/lib/quote/history";
import type { QuoteCountry } from "@/lib/quote/countries";
import { createCountry, deleteCountry, listCountries, setQuoteCountry, updateCountry } from "@/lib/quote/country-store";
import { deleteQuote, getQuote, getQuotePdf, listQuotes, QuoteConflictError, QuoteError, saveQuote } from "@/lib/quote/quotes";

type Result<T> = { ok: true; data: T } | { ok: false; message: string; conflict?: boolean };

/** 고객용 PDF 최대 크기 (로고 포함) */
const MAX_PDF_BASE64 = Math.ceil((3 * 1024 * 1024) / 3) * 4;

async function run<T>(fn: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (error) {
    if (error instanceof QuoteConflictError) return { ok: false, message: error.message, conflict: true };
    if (error instanceof QuoteError) return { ok: false, message: error.message };
    if (error instanceof z.ZodError) {
      console.error(error.issues.slice(0, 3));
      return { ok: false, message: "저장할 견적 데이터 형식이 올바르지 않습니다." };
    }
    console.error(error);
    return { ok: false, message: "견적 이력 저장소(DB)에 접근하지 못했습니다. 잠시 후 다시 시도해 주세요." };
  }
}

export async function fetchQuotes(query?: string): Promise<Result<QuoteListItem[]>> {
  return run(() => listQuotes(z.string().max(100).optional().parse(query)));
}

export async function fetchQuote(id: string): Promise<Result<QuoteRecord>> {
  return run(async () => {
    const quote = await getQuote(z.string().min(1).parse(id));
    if (!quote) throw new QuoteError("견적을 찾을 수 없습니다.");
    return quote;
  });
}

export async function fetchQuotePdf(id: string): Promise<Result<{ data: string; quoteNo: string; fileName: string }>> {
  return run(async () => {
    const pdf = await getQuotePdf(z.string().min(1).parse(id));
    if (!pdf) throw new QuoteError("저장된 PDF가 없습니다.");
    return pdf;
  });
}

/** 견적 저장 (spec 7). 승인된 견적만 저장한다. */
export async function storeQuote(
  snapshot: QuoteSnapshot,
  customerPdfBase64: string | null,
  opts: { overwrite: boolean; copiedFromId?: string | null },
): Promise<Result<QuoteListItem>> {
  return run(async () => {
    const parsed = QuoteSnapshotSchema.parse(snapshot) as QuoteSnapshot;
    if (!parsed.approvedAt) throw new QuoteError("최종 금액을 승인한 견적만 저장할 수 있습니다.");
    const pdf = z
      .string()
      .max(MAX_PDF_BASE64)
      .regex(/^JVBER[A-Za-z0-9+/]*={0,2}$/)
      .nullable()
      .parse(customerPdfBase64);
    return saveQuote(parsed, pdf ? Buffer.from(pdf, "base64") : null, {
      overwrite: z.boolean().parse(opts.overwrite),
      copiedFromId: z.string().nullish().parse(opts.copiedFromId),
    });
  });
}

export async function removeQuote(id: string): Promise<Result<null>> {
  return run(async () => {
    await deleteQuote(z.string().min(1).parse(id));
    return null;
  });
}

/* 나라별 폴더 */

const CountryInput = z.object({
  name: z.string().trim().min(1, "나라 이름을 입력하세요.").max(40),
  code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^([A-Z]{2})?$/, "국가 코드는 영문 2자리(예: VN)로 입력하세요."),
  aliases: z.array(z.string().trim().min(1).max(60)).max(20),
});

function parseCountry(input: unknown) {
  const r = CountryInput.safeParse(input);
  if (!r.success) throw new QuoteError(r.error.issues[0]?.message ?? "입력값을 확인하세요.");
  return r.data;
}

export async function fetchCountries(): Promise<Result<QuoteCountry[]>> {
  return run(() => listCountries());
}

export async function addCountry(input: Omit<QuoteCountry, "id">): Promise<Result<QuoteCountry>> {
  return run(() => createCountry(parseCountry(input)));
}

export async function editCountry(id: string, input: Omit<QuoteCountry, "id">): Promise<Result<QuoteCountry>> {
  return run(() => updateCountry(z.string().min(1).parse(id), parseCountry(input)));
}

/** 폴더만 지운다. 안의 견적은 지워지지 않고 바이어 국가로 다시 분류된다 */
export async function removeCountry(id: string): Promise<Result<null>> {
  return run(async () => {
    await deleteCountry(z.string().min(1).parse(id));
    return null;
  });
}

/** 견적을 특정 나라 폴더로 옮긴다 (null이면 바이어 국가로 자동 분류) */
export async function moveQuoteToCountry(quoteId: string, countryId: string | null): Promise<Result<null>> {
  return run(async () => {
    await setQuoteCountry(z.string().min(1).parse(quoteId), z.string().min(1).nullable().parse(countryId));
    return null;
  });
}
