import { listOpenItems, type OpenItem, type ProductSpec, type ReplyEmail, type RfqAnalysis } from "./schema";

/**
 * AI 없이 만드는 영문 회신 이메일 (AI API 키가 없을 때의 데모용 대체).
 * 사용자가 검토한 사양과 확인 필요 항목으로 정해진 문장 틀을 채운다.
 */

const EN_LABEL: Record<OpenItem["key"], string> = {
  product_type: "Product type",
  capacity: "Capacity (kVA)",
  quantity: "Quantity",
  primary_voltage: "Primary voltage",
  secondary_voltage: "Secondary voltage",
  frequency: "Frequency",
  phase: "Phase",
  winding_material: "Winding material (Copper or Aluminum)",
  cooling: "Cooling method (e.g., ONAN)",
  loop_radial: "Feed type (Loop or Radial)",
  connection: "Connection (e.g., Delta-Wye)",
  incoterms: "Price terms (Incoterms)",
  payment_terms: "Payment terms (e.g., T/T)",
  delivery: "Required delivery date or lead time",
};

function greeting(spec: RfqAnalysis) {
  const name = spec.buyer.contact_name?.trim();
  if (!name) return "Dear Sir or Madam,";
  const last = name.split(/\s+/).at(-1);
  return `Dear ${last ? `Mr./Ms. ${last}` : name},`;
}

function productSummary(p: ProductSpec): string[] {
  const lines: string[] = [];
  const title = [p.phase.value, p.product_type.value ?? p.product_name, p.capacity.value].filter(Boolean).join(", ");
  if (title) lines.push(`- Product: ${title}`);
  if (p.primary_voltage.value || p.secondary_voltage.value) {
    lines.push(`- Primary / Secondary Voltage: ${p.primary_voltage.value ?? "TBC"} / ${p.secondary_voltage.value ?? "TBC"}`);
  }
  if (p.frequency.value) lines.push(`- Frequency: ${p.frequency.value}`);
  if (p.winding_material.value) lines.push(`- Winding: ${p.winding_material.value}`);
  if (p.cooling.value) lines.push(`- Cooling: ${p.cooling.value}`);
  if (p.loop_radial.value) lines.push(`- Feed: ${p.loop_radial.value}`);
  if (p.quantity.value) lines.push(`- Quantity: ${p.quantity.value}`);
  return lines;
}

function question(item: OpenItem, multiProduct: boolean): string {
  const prefix = multiProduct && item.productIndex !== null ? `[Item ${item.productIndex + 1}] ` : "";
  const label = EN_LABEL[item.key];
  if (item.status === "unclear" && item.value) {
    return `${prefix}${label}: We understood this as "${item.value}". Could you please confirm the exact requirement?`;
  }
  return `${prefix}${label}: Please let us know your requirement.`;
}

export function buildTemplateEmail(spec: RfqAnalysis): ReplyEmail {
  const open = listOpenItems(spec);
  const multi = spec.products.length > 1;
  const main = spec.products[0];
  const subjectProduct = [main?.capacity.value, main?.product_type.value ?? main?.product_name].filter(Boolean).join(" ");
  const qty = main?.quantity.value ? ` (${main.quantity.value})` : "";

  const understood = spec.products.flatMap((p, i) =>
    multi ? [`Item ${i + 1}`, ...productSummary(p).map((l) => `  ${l}`)] : productSummary(p),
  );
  if (spec.commercial.incoterms.value) understood.push(`- Price Terms: ${spec.commercial.incoterms.value}`);

  const body = [
    greeting(spec),
    "",
    "Thank you for your inquiry. We appreciate your interest in our products.",
    "",
    "We understand your requirements as follows:",
    ...understood,
    "",
    ...(open.length > 0
      ? [
          "To prepare an accurate quotation, could you kindly confirm the following details?",
          "",
          ...open.map((item, i) => `${i + 1}. ${question(item, multi)}`),
          "",
          "Once we receive this information, we will send you our quotation promptly.",
        ]
      : ["We are now preparing our quotation based on the above and will send it to you shortly."]),
    "",
    "We look forward to hearing from you.",
    "",
    "Best regards,",
    "[Your Name]",
    "[Company Name]",
  ].join("\n");

  return {
    subject: `Re: Inquiry for ${subjectProduct || "Transformers"}${qty}${open.length > 0 ? " – Additional Information Required" : ""}`,
    body,
  };
}
