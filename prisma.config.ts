import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // env()는 값이 없으면 에러를 던져, DATABASE_URL이 없는 CI/Vercel 빌드에서
    // `prisma generate`(DB 연결 불필요)까지 실패하므로 process.env를 사용
    url: process.env.DATABASE_URL ?? "",
  },
});
