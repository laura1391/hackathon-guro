"use server";

import { z } from "zod";
import { CostTemplateInputSchema } from "@/lib/quote/schema";
import {
  copyTemplate,
  createTemplate,
  deleteTemplate,
  getTemplate,
  listRevisions,
  listTemplates,
  TemplateError,
  updateTemplate,
} from "@/lib/quote/templates";
import type { CostTemplate, CostTemplateInput, TemplateChange, TemplateRevision } from "@/lib/quote/types";

type Result<T> = { ok: true; data: T } | { ok: false; message: string };

const SOURCES = ["create", "edit", "copy", "quote", "import"] as const;

async function run<T>(fn: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, data: await fn() };
  } catch (error) {
    if (error instanceof TemplateError) return { ok: false, message: error.message };
    if (error instanceof z.ZodError) {
      return { ok: false, message: error.issues[0]?.message ?? "입력값을 확인해 주세요." };
    }
    console.error(error);
    return { ok: false, message: "원가표 저장소(DB)에 접근하지 못했습니다. 잠시 후 다시 시도해 주세요." };
  }
}

function parseInput(input: CostTemplateInput): CostTemplateInput {
  return CostTemplateInputSchema.parse(input) as CostTemplateInput;
}

export async function fetchTemplates(): Promise<Result<CostTemplate[]>> {
  return run(listTemplates);
}

export async function fetchTemplate(id: string): Promise<Result<CostTemplate | null>> {
  return run(() => getTemplate(z.string().parse(id)));
}

export async function fetchRevisions(id: string): Promise<Result<TemplateRevision[]>> {
  return run(() => listRevisions(z.string().parse(id)));
}

export async function saveNewTemplate(
  input: CostTemplateInput,
  source: "create" | "quote" | "import" = "create",
  note = "",
): Promise<Result<CostTemplate>> {
  return run(() => createTemplate(parseInput(input), { source: z.enum(SOURCES).parse(source), note: z.string().max(500).parse(note) }));
}

/**
 * 기준 원가표 업데이트 — 사용자가 변경 내용을 확인하고 승인했을 때만 호출된다 (spec 4-3).
 */
export async function approveTemplateUpdate(
  id: string,
  input: CostTemplateInput,
  opts: { source: "edit" | "quote" | "import"; note: string; expectedUpdatedAt?: string },
): Promise<Result<{ template: CostTemplate; changes: TemplateChange[] }>> {
  return run(() =>
    updateTemplate(z.string().parse(id), parseInput(input), {
      source: z.enum(SOURCES).parse(opts.source),
      note: z.string().max(500).parse(opts.note),
      expectedUpdatedAt: opts.expectedUpdatedAt,
    }),
  );
}

export async function duplicateTemplate(id: string, name: string): Promise<Result<CostTemplate>> {
  return run(() => copyTemplate(z.string().parse(id), z.string().trim().min(1, "이름을 입력하세요.").max(200).parse(name)));
}

export async function removeTemplate(id: string): Promise<Result<null>> {
  return run(async () => {
    await deleteTemplate(z.string().parse(id));
    return null;
  });
}
