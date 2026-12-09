import { z } from "zod";
import { COST_CATEGORY_KEYS, CURRENCIES, LOGISTICS_STAGE_KEYS, PRODUCT_TYPES } from "./types";

/** 서버로 들어오는 원가표 입력 검증 */
export const CostLineSchema = z.object({
  id: z.string(),
  category: z.enum(COST_CATEGORY_KEYS),
  name: z.string().trim().max(200),
  spec: z.string().max(300),
  qty: z.number().finite().min(0),
  unit: z.string().max(30),
  unitCost: z.number().finite().min(0),
  basis: z.enum(["unit", "order"]),
  stage: z.enum(LOGISTICS_STAGE_KEYS).nullish(),
});

export const CostTemplateInputSchema = z.object({
  name: z.string().trim().min(1, "원가표 이름을 입력하세요.").max(200),
  productType: z.enum(PRODUCT_TYPES.map((p) => p.key) as [string, ...string[]]),
  capacityKva: z.number().finite().positive("용량을 입력하세요."),
  phase: z.number().int().min(1).max(3),
  primaryVoltage: z.string().max(50),
  secondaryVoltage: z.string().max(50),
  windingMaterial: z.enum(["copper", "aluminum"]),
  cooling: z.string().max(50),
  loopRadial: z.enum(["loop", "radial"]).nullable(),
  currency: z.enum(CURRENCIES),
  note: z.string().max(1000),
  lines: z.array(CostLineSchema).max(500),
});
