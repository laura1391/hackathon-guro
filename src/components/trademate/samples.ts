/** 시연용 샘플 문의 (가상의 바이어) */
export const SAMPLE_INQUIRIES = [
  {
    label: "샘플 1: 정보 누락",
    text: `Dear Sales Team,

We are interested in purchasing 10 units of 300kVA Pad-mounted Transformers.

Primary Voltage: 34.5kV
Secondary Voltage: 480Y/277V
Frequency: 60Hz
Phase: 3 Phase
Please provide your quotation with FOB Busan terms.

Best regards,
ABC Corporation`,
  },
  {
    label: "샘플 2: 모호·충돌",
    text: `Hello,

Please quote around 500kVA pad mount transformers, copper or aluminum winding is fine.
Qty: 6 units (we may increase to 8 units depending on the price).

- Primary 34.5 kV / Secondary 480Y/277V, 60Hz, three phase
- ONAN, loop feed
- Note: secondary 208Y/120V may be required for 2 of the units.

Price CIF Houston, payment T/T 30% advance, 70% before shipment.
Delivery needed within 12 weeks.

Regards,
Michael Brown
Example Power Solutions LLC, USA`,
  },
  {
    label: "샘플 3: 정보 충분",
    text: `Subject: RFQ - Pad-mounted Transformer / Project Sunrise

Dear Sir or Madam,

Please submit your best offer for the following:

Pad-mounted Transformer, 3 phase, 750 kVA
- Primary: 34.5 kV, Secondary: 480Y/277 V, 60 Hz
- Winding: Copper
- Cooling: ONAN
- Loop feed, dead-front
- Connection: Delta-Wye (Dyn1)
Quantity: 4 units

Terms: FOB Busan, payment by T/T 30 days after B/L date.
Required delivery: 14 weeks after PO.

Best regards,
Carlos Mendes
Procurement Manager, Example Energia S.A. (Brazil)
c.mendes@example.com`,
  },
] as const;
