-- AlterTable
ALTER TABLE "Quote" ADD COLUMN     "countryId" TEXT;

-- CreateTable
CREATE TABLE "QuoteCountry" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL DEFAULT '',
    "aliases" TEXT[],
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "QuoteCountry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "QuoteCountry_name_key" ON "QuoteCountry"("name");

-- AddForeignKey
ALTER TABLE "Quote" ADD CONSTRAINT "Quote_countryId_fkey" FOREIGN KEY ("countryId") REFERENCES "QuoteCountry"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- 기본 나라 폴더 (필리핀 · 중국 · 미국)
INSERT INTO "QuoteCountry" ("id", "name", "code", "aliases", "sortOrder") VALUES
  ('country_ph', '필리핀', 'PH', ARRAY['Philippines', 'The Philippines', 'Republic of the Philippines', 'PH', 'PHL', 'Pilipinas'], 1),
  ('country_cn', '중국', 'CN', ARRAY['China', 'PRC', 'People''s Republic of China', 'CN', 'CHN', '中国'], 2),
  ('country_us', '미국', 'US', ARRAY['USA', 'United States', 'United States of America', 'U.S.A.', 'U.S.', 'US', 'America'], 3)
ON CONFLICT ("name") DO NOTHING;
