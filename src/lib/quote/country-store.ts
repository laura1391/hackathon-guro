import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import type { QuoteCountry } from "./countries";
import { QuoteError } from "./quotes";

const select = { id: true, name: true, code: true, aliases: true } as const;

/** 별칭 정리: 앞뒤 공백 제거, 이름과 같은 것 · 중복 제거 */
function cleanAliases(name: string, aliases: string[]) {
  const seen = new Set([name.toLowerCase()]);
  return aliases
    .map((a) => a.trim())
    .filter((a) => {
      const k = a.toLowerCase();
      if (!a || seen.has(k)) return false;
      seen.add(k);
      return true;
    });
}

function duplicateName(e: unknown, name: string): never {
  if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
    throw new QuoteError(`'${name}' 폴더가 이미 있습니다.`);
  }
  throw e;
}

export async function listCountries(): Promise<QuoteCountry[]> {
  return prisma.quoteCountry.findMany({ select, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] });
}

export async function createCountry(input: Omit<QuoteCountry, "id">): Promise<QuoteCountry> {
  const last = await prisma.quoteCountry.aggregate({ _max: { sortOrder: true } });
  return prisma.quoteCountry
    .create({
      data: {
        name: input.name,
        code: input.code,
        aliases: cleanAliases(input.name, input.aliases),
        sortOrder: (last._max.sortOrder ?? 0) + 1,
      },
      select,
    })
    .catch((e) => duplicateName(e, input.name));
}

export async function updateCountry(id: string, input: Omit<QuoteCountry, "id">): Promise<QuoteCountry> {
  const exists = await prisma.quoteCountry.findUnique({ where: { id }, select: { id: true } });
  if (!exists) throw new QuoteError("이미 삭제된 폴더입니다.");
  return prisma.quoteCountry
    .update({
      where: { id },
      data: { name: input.name, code: input.code, aliases: cleanAliases(input.name, input.aliases) },
      select,
    })
    .catch((e) => duplicateName(e, input.name));
}

/** 폴더 삭제 — 견적은 그대로 두고 직접 지정했던 폴더만 해제된다 (onDelete: SetNull) */
export async function deleteCountry(id: string): Promise<void> {
  const res = await prisma.quoteCountry.deleteMany({ where: { id } });
  if (res.count === 0) throw new QuoteError("이미 삭제된 폴더입니다.");
}

export async function setQuoteCountry(quoteId: string, countryId: string | null): Promise<void> {
  if (countryId) {
    const exists = await prisma.quoteCountry.findUnique({ where: { id: countryId }, select: { id: true } });
    if (!exists) throw new QuoteError("폴더를 찾을 수 없습니다. 새로고침 후 다시 시도하세요.");
  }
  const res = await prisma.quote.updateMany({ where: { id: quoteId }, data: { countryId } });
  if (res.count === 0) throw new QuoteError("견적을 찾을 수 없습니다.");
}
