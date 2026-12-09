import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // 마이그레이션은 세션 모드 연결(DIRECT_URL)을 사용 — 트랜잭션 풀러(6543)는 마이그레이션에 부적합
    // env()는 값이 없으면 에러를 던져 DB 없는 빌드의 `prisma generate`까지 실패하므로 process.env 사용
    url: process.env.DIRECT_URL ?? process.env.DATABASE_URL ?? "",
  },
});
