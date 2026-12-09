-- CreateTable
CREATE TABLE "Quote" (
    "id" TEXT NOT NULL,
    "quoteNo" TEXT NOT NULL,
    "buyerCompany" TEXT NOT NULL DEFAULT '',
    "buyerCountry" TEXT NOT NULL DEFAULT '',
    "productSummary" TEXT NOT NULL,
    "totalQuantity" INTEGER NOT NULL,
    "currency" TEXT NOT NULL,
    "incoterms" TEXT NOT NULL DEFAULT '',
    "krwPerUsd" DOUBLE PRECISION NOT NULL,
    "total" DOUBLE PRECISION NOT NULL,
    "totalCostKrw" DOUBLE PRECISION NOT NULL,
    "marginPct" DOUBLE PRECISION NOT NULL,
    "approvedAt" TIMESTAMP(3),
    "copiedFromId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "snapshot" JSONB NOT NULL,
    "customerPdf" BYTEA,

    CONSTRAINT "Quote_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Quote_quoteNo_key" ON "Quote"("quoteNo");

-- CreateIndex
CREATE INDEX "Quote_createdAt_idx" ON "Quote"("createdAt");

-- CreateIndex
CREATE INDEX "Quote_buyerCompany_idx" ON "Quote"("buyerCompany");
