import type { ReplyEmail, RfqAnalysis, SpecField } from "@/lib/rfq/schema";
import { SAMPLE_INQUIRIES } from "./samples";

/**
 * 첫 화면에 보여주는 예시.
 * spec.md 기능 1의 입력 예시와, 그 문의를 기능 2 규칙(없는 정보는 생성하지 않음)대로 분석한 결과를 미리 저장해 둔 것.
 * 사용자가 'AI 분석하기'를 누르면 실제 AI 분석 결과로 바뀐다.
 */
export const DEMO_INQUIRY = SAMPLE_INQUIRIES[0].text;

const provided = (value: string): SpecField => ({ value, status: "provided", note: null });
const missing: SpecField = { value: null, status: "missing", note: null };

export const DEMO_ANALYSIS: RfqAnalysis = {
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
  commercial: {
    incoterms: provided("FOB Busan"),
    payment_terms: missing,
    delivery: missing,
  },
};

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
