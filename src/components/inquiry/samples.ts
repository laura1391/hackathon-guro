/** 시연용 샘플 문의 (가상의 바이어) */
export const SAMPLE_INQUIRIES = [
  {
    label: "샘플: 정보 누락",
    text: `Subject: Inquiry for transformers

Hello,

We are a distributor of industrial power equipment in Germany.
We are interested in your toroidal transformers for our new LED lighting project.

Please send us your best price for 500VA toroidal transformers, around 2,000 pcs.
CE certification is required.

Looking forward to your quotation.

Best regards,
Thomas Müller
Purchasing Manager
Example Elektro GmbH`,
  },
  {
    label: "샘플: 정보 충분",
    text: `Subject: RFQ - Control Transformers / Q3 order

Dear Sales Team,

Please quote the following items:

1) Control transformer, single-phase, 1 kVA
   Primary 400V / Secondary 230V, 50Hz
   Quantity: 300 pcs

2) Control transformer, single-phase, 3 kVA
   Primary 400V / Secondary 24V, 50Hz
   Quantity: 120 pcs

Required delivery: within 8 weeks after PO.
Price terms: FOB Busan. Payment: T/T 30 days.
UL certification is preferred.

Kind regards,
Sarah Johnson
Procurement, Example Automation Inc. (USA)
sarah.johnson@example.com`,
  },
] as const;
