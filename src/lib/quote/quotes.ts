import "server-only";
import { prisma } from "@/lib/prisma";
import { summarizeSnapshot, type QuoteListItem, type QuoteRecord, type QuoteSnapshot } from "./history";
import type { Currency } from "./types";

export class QuoteError extends Error {}
/** 같은 견적 번호가 이미 저장되어 있음 — 덮어쓸지 사용자 확인 필요 */
export class QuoteConflictError extends QuoteError {}

const listSelect = {
  id: true,
  quoteNo: true,
  buyerCompany: true,
  buyerCountry: true,
  productSummary: true,
  totalQuantity: true,
  currency: true,
  incoterms: true,
  krwPerUsd: true,
  total: true,
  totalCostKrw: true,
  marginPct: true,
  approvedAt: true,
  copiedFromId: true,
  createdAt: true,
  updatedAt: true,
} as const;

type ListRow = {
  [K in keyof typeof listSelect]: K extends "approvedAt"
    ? Date | null
    : K extends "createdAt" | "updatedAt"
      ? Date
      : K extends "copiedFromId"
        ? string | null
        : K extends "totalQuantity" | "krwPerUsd" | "total" | "totalCostKrw" | "marginPct"
          ? number
          : string;
};

function toListItem(row: ListRow): QuoteListItem {
  return {
    ...row,
    currency: row.currency as Currency,
    approvedAt: row.approvedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listQuotes(query?: string): Promise<QuoteListItem[]> {
  const q = query?.trim();
  const rows = await prisma.quote.findMany({
    select: listSelect,
    where: q
      ? {
          OR: [
            { quoteNo: { contains: q, mode: "insensitive" } },
            { buyerCompany: { contains: q, mode: "insensitive" } },
            { productSummary: { contains: q, mode: "insensitive" } },
          ],
        }
      : undefined,
    orderBy: { createdAt: "desc" },
    take: 200,
  });
  return rows.map(toListItem);
}

export async function getQuote(id: string): Promise<QuoteRecord | null> {
  const row = await prisma.quote.findUnique({ where: { id }, select: { ...listSelect, snapshot: true } });
  if (!row) return null;
  const pdf = await prisma.quote.count({ where: { id, customerPdf: { not: null } } });
  const { snapshot, ...rest } = row;
  return { ...toListItem(rest), snapshot: snapshot as unknown as QuoteSnapshot, hasPdf: pdf > 0 };
}

/** 저장된 고객 발송용 PDF (base64) */
export async function getQuotePdf(id: string): Promise<{ data: string; quoteNo: string } | null> {
  const row = await prisma.quote.findUnique({ where: { id }, select: { customerPdf: true, quoteNo: true } });
  if (!row?.customerPdf) return null;
  return { data: Buffer.from(row.customerPdf).toString("base64"), quoteNo: row.quoteNo };
}

/**
 * 견적 저장. 같은 견적 번호가 있으면 overwrite일 때만 덮어쓴다.
 * 요약값(총액·마진 등)은 스냅샷에서 서버가 다시 계산한다.
 */
export async function saveQuote(
  snapshot: QuoteSnapshot,
  customerPdf: Buffer | null,
  opts: { overwrite: boolean; copiedFromId?: string | null },
): Promise<QuoteListItem> {
  const summary = summarizeSnapshot(snapshot);
  const existing = await prisma.quote.findUnique({ where: { quoteNo: summary.quoteNo }, select: { id: true } });
  if (existing && !opts.overwrite) {
    throw new QuoteConflictError(`견적 번호 ${summary.quoteNo}는 이미 저장되어 있습니다.`);
  }
  const data = {
    ...summary,
    snapshot: snapshot as object,
    ...(customerPdf ? { customerPdf: new Uint8Array(customerPdf) } : {}),
  };
  const row = existing
    ? await prisma.quote.update({ where: { id: existing.id }, data, select: listSelect })
    : await prisma.quote.create({ data: { ...data, copiedFromId: opts.copiedFromId ?? null }, select: listSelect });
  return toListItem(row);
}

export async function deleteQuote(id: string): Promise<void> {
  const res = await prisma.quote.deleteMany({ where: { id } });
  if (res.count === 0) throw new QuoteError("이미 삭제된 견적입니다.");
}
