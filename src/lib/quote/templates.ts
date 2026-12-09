import "server-only";
import { prisma } from "@/lib/prisma";
import type { Prisma } from "@/generated/prisma/client";
import { diffTemplate } from "./diff";
import {
  templateToInput,
  type CostLine,
  type CostTemplate,
  type CostTemplateInput,
  type TemplateChange,
  type TemplateRevision,
} from "./types";

const withLines = { lines: { orderBy: { sortOrder: "asc" } } } as const;

type TemplateRow = Prisma.CostTemplateGetPayload<{ include: typeof withLines }>;

function toTemplate(row: TemplateRow): CostTemplate {
  return {
    id: row.id,
    name: row.name,
    productType: row.productType as CostTemplate["productType"],
    capacityKva: row.capacityKva,
    phase: row.phase,
    primaryVoltage: row.primaryVoltage,
    secondaryVoltage: row.secondaryVoltage,
    windingMaterial: row.windingMaterial as CostTemplate["windingMaterial"],
    cooling: row.cooling,
    loopRadial: row.loopRadial as CostTemplate["loopRadial"],
    currency: row.currency as CostTemplate["currency"],
    note: row.note,
    copiedFromId: row.copiedFromId,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    lines: row.lines.map((l) => ({
      id: l.id,
      category: l.category as CostLine["category"],
      name: l.name,
      spec: l.spec,
      qty: l.qty,
      unit: l.unit,
      unitCost: l.unitCost,
      basis: l.basis as CostLine["basis"],
      stage: (l.stage as CostLine["stage"]) ?? null,
    })),
  };
}

const toInput = templateToInput;

const metaData = (input: CostTemplateInput) => ({
  name: input.name,
  productType: input.productType,
  capacityKva: input.capacityKva,
  phase: input.phase,
  primaryVoltage: input.primaryVoltage,
  secondaryVoltage: input.secondaryVoltage,
  windingMaterial: input.windingMaterial,
  cooling: input.cooling,
  loopRadial: input.loopRadial,
  currency: input.currency,
  note: input.note,
});

const lineData = (lines: CostLine[]) =>
  lines.map((l, i) => ({
    sortOrder: i,
    category: l.category,
    name: l.name,
    spec: l.spec,
    qty: l.qty,
    unit: l.unit,
    unitCost: l.unitCost,
    basis: l.basis,
    stage: l.category === "logistics" ? (l.stage ?? null) : null,
  }));

export async function listTemplates(): Promise<CostTemplate[]> {
  const rows = await prisma.costTemplate.findMany({
    include: withLines,
    orderBy: [{ productType: "asc" }, { capacityKva: "asc" }, { name: "asc" }],
  });
  return rows.map(toTemplate);
}

export async function getTemplate(id: string): Promise<CostTemplate | null> {
  const row = await prisma.costTemplate.findUnique({ where: { id }, include: withLines });
  return row ? toTemplate(row) : null;
}

export async function listRevisions(templateId: string): Promise<TemplateRevision[]> {
  const rows = await prisma.costTemplateRevision.findMany({
    where: { templateId },
    orderBy: { createdAt: "desc" },
    take: 50,
    select: { id: true, createdAt: true, source: true, note: true, changes: true },
  });
  return rows.map((r) => ({
    id: r.id,
    createdAt: r.createdAt.toISOString(),
    source: r.source as TemplateRevision["source"],
    note: r.note,
    changes: r.changes as TemplateChange[],
  }));
}

export async function createTemplate(
  input: CostTemplateInput,
  opts: { source: TemplateRevision["source"]; note?: string; copiedFromId?: string } ,
): Promise<CostTemplate> {
  const row = await prisma.$transaction(async (tx) => {
    const created = await tx.costTemplate.create({
      data: { ...metaData(input), copiedFromId: opts.copiedFromId ?? null, lines: { create: lineData(input.lines) } },
      include: withLines,
    });
    await tx.costTemplateRevision.create({
      data: {
        templateId: created.id,
        source: opts.source,
        note: opts.note ?? "",
        changes: [] as Prisma.InputJsonValue,
        snapshot: toInput(toTemplate(created)) as unknown as Prisma.InputJsonValue,
      },
    });
    return created;
  });
  return toTemplate(row);
}

/**
 * 기준 원가표 업데이트. 변경 내용을 이력으로 남긴다.
 * expectedUpdatedAt: 화면에서 불러온 시점의 수정일 — 그 사이 다른 곳에서 바뀌었으면 거부한다.
 */
export async function updateTemplate(
  id: string,
  input: CostTemplateInput,
  opts: { source: TemplateRevision["source"]; note?: string; expectedUpdatedAt?: string },
): Promise<{ template: CostTemplate; changes: TemplateChange[] }> {
  return prisma.$transaction(async (tx) => {
    const currentRow = await tx.costTemplate.findUnique({ where: { id }, include: withLines });
    if (!currentRow) throw new TemplateError("원가표를 찾을 수 없습니다. 삭제되었을 수 있습니다.");
    const current = toTemplate(currentRow);
    if (opts.expectedUpdatedAt && opts.expectedUpdatedAt !== current.updatedAt) {
      throw new TemplateError(
        "그 사이 다른 곳에서 이 원가표가 수정되었습니다. 원가표를 다시 불러온 뒤 변경해 주세요.",
      );
    }
    const changes = diffTemplate(toInput(current), input);
    if (changes.length === 0) return { template: current, changes };

    await tx.costTemplateLine.deleteMany({ where: { templateId: id } });
    const updated = await tx.costTemplate.update({
      where: { id },
      data: { ...metaData(input), lines: { create: lineData(input.lines) } },
      include: withLines,
    });
    await tx.costTemplateRevision.create({
      data: {
        templateId: id,
        source: opts.source,
        note: opts.note ?? "",
        changes: changes as unknown as Prisma.InputJsonValue,
        snapshot: toInput(toTemplate(updated)) as unknown as Prisma.InputJsonValue,
      },
    });
    return { template: toTemplate(updated), changes };
  });
}

export async function copyTemplate(id: string, name: string): Promise<CostTemplate> {
  const source = await getTemplate(id);
  if (!source) throw new TemplateError("복사할 원가표를 찾을 수 없습니다.");
  return createTemplate(
    { ...toInput(source), name },
    { source: "copy", note: `'${source.name}'에서 복사`, copiedFromId: source.id },
  );
}

export async function deleteTemplate(id: string): Promise<void> {
  await prisma.costTemplate.delete({ where: { id } });
}

export class TemplateError extends Error {}
