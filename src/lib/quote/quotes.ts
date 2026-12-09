import "server-only";
import { prisma } from "@/lib/prisma";
import { summarizeSnapshot, type QuoteListItem, type QuoteRecord, type QuoteSnapshot } from "./history";
import { quoteFileName } from "./report";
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
  countryId: true,
  createdAt: true,
  updatedAt: true,
} as const;

type ListRow = {
  [K in keyof typeof listSelect]: K extends "approvedAt"
    ? Date | null
    : K extends "createdAt" | "updatedAt"
      ? Date
      : K extends "copiedFromId" | "countryId"
        ? string | null
        : K extends "totalQuantity" | "krwPerUsd" | "total" | "totalCostKrw" | "marginPct"
          ? number
          : string;
};

function toListItem(row: ListRow, hasPdf: boolean): QuoteListItem {
  return {
    ...row,
    currency: row.currency as Currency,
    approvedAt: row.approvedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    hasPdf,
  };
}

/** 주어진 견적 중 고객용 PDF가 저장된 것 (PDF 본문은 읽지 않는다) */
async function idsWithPdf(ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const rows = await prisma.quote.findMany({
    where: { id: { in: ids }, customerPdf: { not: null } },
    select: { id: true },
  });
  return new Set(rows.map((r) => r.id));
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
  const withPdf = await idsWithPdf(rows.map((r) => r.id));
  return rows.map((r) => toListItem(r, withPdf.has(r.id)));
}

export async function getQuote(id: string): Promise<QuoteRecord | null> {
  const row = await prisma.quote.findUnique({ where: { id }, select: { ...listSelect, snapshot: true } });
  if (!row) return null;
  const withPdf = await idsWithPdf([id]);
  const { snapshot, ...rest } = row;
  return { ...toListItem(rest, withPdf.has(id)), snapshot: snapshot as unknown as QuoteSnapshot };
}

/** 대시보드 (spec 8-1): 견적 작성 건수 · 최근 견적 · 진행 현황 */
export type DashboardData = {
  totalQuotes: number;
  thisMonth: number;
  withPdf: number;
  templateCount: number;
  /** 이번 달 견적 총액 (통화별) */
  monthTotals: { currency: Currency; total: number }[];
  /** 최근 6개월 월별 작성 건수 (오래된 달부터) */
  monthly: { month: string; count: number }[];
  recent: (QuoteListItem & { validUntil: string | null })[];
};

export async function getDashboard(now = new Date()): Promise<DashboardData> {
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1);
  const [totalQuotes, thisMonth, withPdf, templateCount, totals, recentRows, sinceRows] = await Promise.all([
    prisma.quote.count(),
    prisma.quote.count({ where: { createdAt: { gte: monthStart } } }),
    prisma.quote.count({ where: { customerPdf: { not: null } } }),
    prisma.costTemplate.count(),
    prisma.quote.groupBy({ by: ["currency"], where: { createdAt: { gte: monthStart } }, _sum: { total: true } }),
    prisma.quote.findMany({ select: { ...listSelect, snapshot: true }, orderBy: { createdAt: "desc" }, take: 6 }),
    prisma.quote.findMany({ select: { createdAt: true }, where: { createdAt: { gte: sixMonthsAgo } } }),
  ]);

  const monthly = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - 5 + i, 1);
    return { key: `${d.getFullYear()}-${d.getMonth()}`, month: `${d.getMonth() + 1}월`, count: 0 };
  });
  for (const r of sinceRows) {
    const m = monthly.find((x) => x.key === `${r.createdAt.getFullYear()}-${r.createdAt.getMonth()}`);
    if (m) m.count++;
  }

  const pdfIds = await idsWithPdf(recentRows.map((r) => r.id));
  return {
    totalQuotes,
    thisMonth,
    withPdf,
    templateCount,
    monthTotals: totals.map((t) => ({ currency: t.currency as Currency, total: t._sum.total ?? 0 })),
    monthly: monthly.map(({ month, count }) => ({ month, count })),
    recent: recentRows.map(({ snapshot, ...row }) => ({
      ...toListItem(row, pdfIds.has(row.id)),
      validUntil: (snapshot as unknown as QuoteSnapshot | null)?.meta?.validUntil ?? null,
    })),
  };
}

/** 저장된 고객 발송용 PDF (base64) */
export async function getQuotePdf(id: string): Promise<{ data: string; quoteNo: string; fileName: string } | null> {
  const row = await prisma.quote.findUnique({
    where: { id },
    select: { customerPdf: true, quoteNo: true, buyerCompany: true, createdAt: true, snapshot: true },
  });
  if (!row?.customerPdf) return null;
  const meta = (row.snapshot as unknown as QuoteSnapshot | null)?.meta;
  const fileName = quoteFileName(
    { buyerCompany: meta?.buyerCompany ?? row.buyerCompany, date: meta?.date ?? row.createdAt.toISOString().slice(0, 10) },
    "customer",
  );
  return { data: Buffer.from(row.customerPdf).toString("base64"), quoteNo: row.quoteNo, fileName };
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
  return toListItem(row, customerPdf !== null || (await idsWithPdf([row.id])).has(row.id));
}

export async function deleteQuote(id: string): Promise<void> {
  const res = await prisma.quote.deleteMany({ where: { id } });
  if (res.count === 0) throw new QuoteError("이미 삭제된 견적입니다.");
}
