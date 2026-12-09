import type { ReplyEmail, RfqAnalysis, SpecField } from "./schema";
import { SAMPLE_INQUIRIES } from "./samples";

/**
 * 데모용으로 미리 저장한 분석 결과.
 * - 첫 화면 예시 (spec.md 기능 1 입력 예시)
 * - AI API 키가 없거나 잘못된 환경에서 샘플 문의를 분석할 때의 대체 결과
 * 각 결과는 기능 2 규칙(문의에 없는 정보는 생성하지 않음)에 따라 작성했다.
 */

const provided = (value: string): SpecField => ({ value, status: "provided", note: null });
const unclear = (value: string, note: string): SpecField => ({ value, status: "unclear", note });
const missing: SpecField = { value: null, status: "missing", note: null };

/** 샘플 1 — spec 기능 1 입력 예시 (정보 누락) */
const SAMPLE_1: RfqAnalysis = {
  summary_ko:
    "ABC Corporation이 300kVA 3상 Pad-mounted 변압기 10대(1차 34.5kV / 2차 480Y/277V, 60Hz)에 대해 FOB 부산 조건의 견적을 요청했습니다. 권선 재질, 냉각 방식, Loop/Radial 타입과 결제 조건, 납기는 문의에 없어 확인이 필요합니다.",
  buyer: { company: "ABC Corporation", contact_name: null, email: null, country: null },
  products: [
    {
      product_name: "Pad-mounted Transformer",
      product_type: provided("Pad-mounted Transformer"),
      capacity: provided("300 kVA"),
      quantity: provided("10 Units"),
      primary_voltage: provided("34.5 kV"),
      secondary_voltage: provided("480Y/277 V"),
      frequency: provided("60 Hz"),
      phase: provided("3 Phase"),
      winding_material: missing,
      cooling: missing,
      loop_radial: missing,
      connection: missing,
      other_specs: [],
    },
  ],
  commercial: { incoterms: provided("FOB Busan"), payment_terms: missing, delivery: missing },
};

/** 샘플 2 — 모호·충돌 */
const SAMPLE_2: RfqAnalysis = {
  summary_ko:
    "미국 Example Power Solutions LLC의 Michael Brown이 약 500kVA 3상 Pad-mounted 변압기 6대(가격에 따라 8대까지)를 CIF Houston 조건으로 문의했습니다. 용량이 '약 500kVA'로 모호하고, 권선 재질을 정하지 않았으며, 일부 수량의 2차 전압이 다를 수 있어 확인이 필요합니다.",
  buyer: { company: "Example Power Solutions LLC", contact_name: "Michael Brown", email: null, country: "USA" },
  products: [
    {
      product_name: "Pad mount transformer",
      product_type: provided("Pad-mounted Transformer"),
      capacity: unclear("around 500kVA", "'around'로 표현되어 정확한 용량(500kVA 여부) 확인이 필요합니다."),
      quantity: unclear("6 units (may increase to 8 units)", "6대 기준이나 가격에 따라 8대로 늘 수 있다고 해, 견적 기준 수량 확인이 필요합니다."),
      primary_voltage: provided("34.5 kV"),
      secondary_voltage: unclear("480Y/277V", "2대는 208Y/120V가 필요할 수 있다고 언급되어, 제품별 2차 전압 확인이 필요합니다."),
      frequency: provided("60Hz"),
      phase: provided("three phase"),
      winding_material: unclear("copper or aluminum", "동·알루미늄 모두 가능하다고 해, 견적 기준 재질 선택이 필요합니다."),
      cooling: provided("ONAN"),
      loop_radial: provided("loop feed"),
      connection: missing,
      other_specs: [],
    },
  ],
  commercial: {
    incoterms: provided("CIF Houston"),
    payment_terms: provided("T/T 30% advance, 70% before shipment"),
    delivery: provided("within 12 weeks"),
  },
};

/** 샘플 3 — 정보 충분 */
const SAMPLE_3: RfqAnalysis = {
  summary_ko:
    "브라질 Example Energia S.A.의 Carlos Mendes가 750kVA 3상 Pad-mounted 변압기 4대(동 권선, ONAN, Loop feed, Dyn1)를 FOB 부산 조건으로 요청했습니다. 견적에 필요한 정보가 모두 있습니다.",
  buyer: {
    company: "Example Energia S.A.",
    contact_name: "Carlos Mendes",
    email: "c.mendes@example.com",
    country: "Brazil",
  },
  products: [
    {
      product_name: "Pad-mounted Transformer",
      product_type: provided("Pad-mounted Transformer"),
      capacity: provided("750 kVA"),
      quantity: provided("4 units"),
      primary_voltage: provided("34.5 kV"),
      secondary_voltage: provided("480Y/277 V"),
      frequency: provided("60 Hz"),
      phase: provided("3 phase"),
      winding_material: provided("Copper"),
      cooling: provided("ONAN"),
      loop_radial: provided("Loop feed"),
      connection: provided("Delta-Wye (Dyn1)"),
      other_specs: ["Dead-front"],
    },
  ],
  commercial: {
    incoterms: provided("FOB Busan"),
    payment_terms: provided("T/T 30 days after B/L date"),
    delivery: provided("14 weeks after PO"),
  },
};

const DEMO_RESULTS = [SAMPLE_1, SAMPLE_2, SAMPLE_3];

const normalize = (s: string) => s.replace(/\s+/g, " ").trim().toLowerCase();

/** 입력이 샘플 문의와 같으면 저장된 분석 결과를 돌려준다 (공백 차이는 무시) */
export function findDemoAnalysis(inquiry: string): RfqAnalysis | null {
  const n = normalize(inquiry);
  const i = SAMPLE_INQUIRIES.findIndex((s) => normalize(s.text) === n);
  return i >= 0 ? structuredClone(DEMO_RESULTS[i]) : null;
}

/** 첫 화면 예시 */
export const DEMO_INQUIRY = SAMPLE_INQUIRIES[0].text;
export const DEMO_ANALYSIS: RfqAnalysis = SAMPLE_1;

export const DEMO_EMAIL: ReplyEmail = {
  subject: "Re: Inquiry for 300kVA Pad-mounted Transformers (10 Units) – Additional Information Required",
  body: `Dear Sir or Madam,

Thank you for your inquiry regarding our Pad-mounted Transformers. We appreciate your interest in our products.

We understand your requirements as follows:
- Product: 3-phase Pad-mounted Transformer, 300 kVA
- Primary / Secondary Voltage: 34.5 kV / 480Y/277 V
- Frequency: 60 Hz
- Quantity: 10 Units
- Price Terms: FOB Busan

To prepare an accurate quotation, could you kindly confirm the following details?

1. Winding material: Copper or Aluminum?
2. Cooling method: Is ONAN acceptable, or do you require another type?
3. Feed type: Loop feed or Radial feed?
4. Payment terms: Please let us know your preferred payment terms (e.g., T/T).
5. Delivery: Your required delivery date or lead time.

Once we receive this information, we will send you our quotation promptly.

We look forward to hearing from you.

Best regards,
[Your Name]
[Company Name]`,
};
