-- CreateTable
CREATE TABLE "CostTemplate" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "productType" TEXT NOT NULL,
    "capacityKva" DOUBLE PRECISION NOT NULL,
    "phase" INTEGER NOT NULL,
    "primaryVoltage" TEXT NOT NULL,
    "secondaryVoltage" TEXT NOT NULL,
    "windingMaterial" TEXT NOT NULL,
    "cooling" TEXT NOT NULL,
    "loopRadial" TEXT,
    "currency" TEXT NOT NULL DEFAULT 'KRW',
    "note" TEXT NOT NULL DEFAULT '',
    "copiedFromId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CostTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CostTemplateLine" (
    "id" TEXT NOT NULL,
    "templateId" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL,
    "category" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "spec" TEXT NOT NULL DEFAULT '',
    "qty" DOUBLE PRECISION NOT NULL,
    "unit" TEXT NOT NULL,
    "unitCost" DOUBLE PRECISION NOT NULL,
    "basis" TEXT NOT NULL,

    CONSTRAINT "CostTemplateLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CostTemplateRevision" (
    "id" TEXT NOT NULL,
    "templateId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "source" TEXT NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',
    "changes" JSONB NOT NULL,
    "snapshot" JSONB NOT NULL,

    CONSTRAINT "CostTemplateRevision_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CostTemplate_productType_capacityKva_idx" ON "CostTemplate"("productType", "capacityKva");

-- CreateIndex
CREATE INDEX "CostTemplateLine_templateId_sortOrder_idx" ON "CostTemplateLine"("templateId", "sortOrder");

-- CreateIndex
CREATE INDEX "CostTemplateRevision_templateId_createdAt_idx" ON "CostTemplateRevision"("templateId", "createdAt");

-- AddForeignKey
ALTER TABLE "CostTemplateLine" ADD CONSTRAINT "CostTemplateLine_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "CostTemplate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CostTemplateRevision" ADD CONSTRAINT "CostTemplateRevision_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "CostTemplate"("id") ON DELETE CASCADE ON UPDATE CASCADE;
