import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { Prisma, PrismaClient } from "@/generated/prisma/client";

// 개발 중 HMR로 인해 PrismaClient가 여러 번 생성되는 것을 방지
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function createPrismaClient() {
  // 런타임은 트랜잭션 풀러(DATABASE_URL)를 사용 — 서버리스 환경에서 연결 수를 아낀다
  const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
  return new PrismaClient({ adapter });
}

/**
 * 개발 서버를 켠 채로 스키마에 모델을 추가하고 `prisma generate`를 하면, globalThis에 남은 예전 클라이언트에는
 * 새 모델(예: prisma.quote)이 없어 "Cannot read properties of undefined"가 난다. 모델이 빠져 있으면 새로 만든다.
 */
function hasAllModels(client: PrismaClient) {
  return Object.values(Prisma.ModelName).every((name) => (client as unknown as Record<string, unknown>)[name[0].toLowerCase() + name.slice(1)] !== undefined);
}

const cached = globalForPrisma.prisma;
if (cached && !hasAllModels(cached)) void cached.$disconnect().catch(() => {});

export const prisma = cached && hasAllModels(cached) ? cached : createPrismaClient();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
