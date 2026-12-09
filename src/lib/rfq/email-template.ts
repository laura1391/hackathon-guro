import {
  listOpenItems,
  type EmailRequest,
  type OpenItem,
  type ProductSpec,
  type QuoteSummary,
  type ReplyEmail,
  type RfqAnalysis,
} from "./schema";

/**
 * AI 없이 정해진 문장 틀로 만드는 영문 이메일 (AI API 키가 없을 때의 데모용 대체).
 * 가격·납기는 승인된 견적과 담당자 메모에 있는 값만 쓰고, 없으면 대괄호 자리표시자로 남긴다.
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

const money = (n: number, currency: QuoteSummary["currency"]) =>
  currency === "USD"
    ? `US$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    : `KRW ${Math.round(n).toLocaleString("en-US")}`;

const noteLines = (note: string): string[] => (note.trim() ? ["", note.trim()] : []);

function quoteTerms(q: QuoteSummary): string[] {
  return [
    `- Total Amount: ${money(q.total, q.currency)} (${q.incoterms || "[price terms]"})`,
    `- Payment Terms: ${q.paymentTerms || "[payment terms to be confirmed]"}`,
    `- Delivery: ${q.delivery || "[lead time to be confirmed]"}`,
    `- Validity: until ${q.validUntil}`,
  ];
}

function quoteItems(q: QuoteSummary): string[] {
  const multi = q.items.length > 1;
  return q.items.map(
    (item, i) =>
      `${multi ? `${i + 1}. ` : "- "}${item.description}: ${item.quantity.toLocaleString("en-US")} ${item.unit} x ${money(
        item.unitPrice,
        q.currency,
      )} = ${money(item.unitPrice * item.quantity, q.currency)}`,
  );
}

function subjectProduct(spec: RfqAnalysis): string {
  const main = spec.products[0];
  const name = [main?.capacity.value, main?.product_type.value ?? main?.product_name].filter(Boolean).join(" ");
  const qty = main?.quantity.value ? ` (${main.quantity.value})` : "";
  return `${name || "Transformers"}${qty}`;
}

function understoodLines(spec: RfqAnalysis): string[] {
  const multi = spec.products.length > 1;
  const lines = spec.products.flatMap((p, i) =>
    multi ? [`Item ${i + 1}`, ...productSummary(p).map((l) => `  ${l}`)] : productSummary(p),
  );
  if (spec.commercial.incoterms.value) lines.push(`- Price Terms: ${spec.commercial.incoterms.value}`);
  return lines;
}

export function buildTemplateEmail(spec: RfqAnalysis, req: EmailRequest): ReplyEmail {
  const open = listOpenItems(spec);
  const multi = spec.products.length > 1;
  const product = subjectProduct(spec);
  const q = req.quote;
  let subject: string;
  let lines: string[];

  switch (req.type) {
    case "missing":
      subject = `Re: Inquiry for ${product} – Additional Information Required`;
      lines = [
        "Thank you for your inquiry. We appreciate your interest in our products.",
        "",
        "We understand your requirements as follows:",
        ...understoodLines(spec),
        "",
        "To prepare an accurate quotation, could you kindly confirm the following details?",
        "",
        ...(open.length > 0
          ? open.map((item, i) => `${i + 1}. ${question(item, multi)}`)
          : ["1. [Please add the details to be confirmed]"]),
        ...noteLines(req.note),
        "",
        "Once we receive this information, we will send you our quotation promptly.",
      ];
      break;
    case "price_delivery":
      subject = `Re: Price and Delivery for ${product}${q ? ` – Quotation ${q.quoteNo}` : ""}`;
      lines = [
        "Thank you for your continued interest in our products.",
        "",
        "Please find our price and delivery information below:",
        "",
        ...(q ? [...quoteItems(q), ...quoteTerms(q)] : ["[Price and delivery details]"]),
        ...noteLines(req.note),
        "",
        "Please let us know if you would like to proceed or if you have any questions.",
      ];
      break;
    case "quote_attached":
      subject = q ? `Quotation ${q.quoteNo} for ${product}` : `Quotation for ${product}`;
      lines = [
        "Thank you for your inquiry.",
        "",
        `Please find attached our quotation${q ? ` (${q.attachmentName})` : ""} for your review.`,
        ...(q ? ["", "Summary:", `- Quotation No.: ${q.quoteNo}`, ...quoteTerms(q)] : []),
        ...noteLines(req.note),
        "",
        "Should you have any questions, please feel free to contact us.",
      ];
      break;
    case "general":
      subject = `Re: ${product}`;
      lines = [req.note.trim() || "[Please write your message]"];
      break;
    case "ack":
    default:
      subject = `Re: Inquiry for ${product}`;
      lines = [
        "Thank you for your inquiry. We appreciate your interest in our products.",
        "",
        "We understand your requirements as follows:",
        ...understoodLines(spec),
        ...noteLines(req.note),
        "",
        "We are now preparing our quotation based on the above and will send it to you shortly.",
      ];
  }

  return {
    subject,
    body: [
      greeting(spec),
      "",
      ...lines,
      "",
      "We look forward to hearing from you.",
      "",
      "Best regards,",
      "[Your Name]",
      "[Company Name]",
    ].join("\n"),
  };
}
