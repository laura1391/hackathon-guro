import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, type Prisma } from "../src/generated/prisma/client";
import { SEED_TEMPLATES } from "../src/lib/quote/seed-data";

/**
 * 시연용 샘플 원가표 등록.
 * 같은 이름의 원가표가 이미 있으면 건너뛴다 (사용자가 수정한 원가표를 덮어쓰지 않음).
 */
const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DIRECT_URL ?? process.env.DATABASE_URL }),
});

async function main() {
  let created = 0;
  for (const t of SEED_TEMPLATES) {
    const exists = await prisma.costTemplate.findFirst({ where: { name: t.name }, select: { id: true } });
    if (exists) continue;
    const { lines, ...meta } = t;
    const row = await prisma.costTemplate.create({
      data: { ...meta, lines: { create: lines.map((l, i) => ({ ...l, sortOrder: i })) } },
      include: { lines: { orderBy: { sortOrder: "asc" } } },
    });
    await prisma.costTemplateRevision.create({
      data: {
        templateId: row.id,
        source: "create",
        note: "샘플 데이터 등록",
        changes: [] as Prisma.InputJsonValue,
        snapshot: t as unknown as Prisma.InputJsonValue,
      },
    });
    created++;
  }
  console.log(`🌱 샘플 원가표 ${created}개 등록 (전체 ${SEED_TEMPLATES.length}개 중)`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
