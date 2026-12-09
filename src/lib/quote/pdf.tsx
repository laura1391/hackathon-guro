import { Document, Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { setupPdfFonts } from "./pdf-fonts";
import type { QuoteItem, QuoteMeta } from "./report";
import type { Currency } from "./types";

export type { QuoteItem, QuoteMeta } from "./report";

const CURRENCY_NAME: Record<Currency, string> = { USD: "US Dollars (USD)", KRW: "Korean Won (KRW)" };

const amount = (n: number, currency: Currency) =>
  currency === "USD"
    ? n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : Math.round(n).toLocaleString("en-US");

/** 견적서 색 (화면 미리보기 QuoteStep과 같은 값) — 네이비 + 하늘색 포인트 */
export const QUOTE_COLORS = {
  navy: "#0c1a36",
  navy2: "#1d3c72",
  accent: "#0ea5e9",
  accentLight: "#bae6fd",
  tint: "#eef3fa",
  zebra: "#f6f9fc",
  border: "#dbe3ef",
  muted: "#64748b",
  ink: "#0f172a",
} as const;
const C = QUOTE_COLORS;

const s = StyleSheet.create({
  page: { paddingBottom: 56, fontSize: 9, fontFamily: "Helvetica", color: C.ink },
  /* 상단 네이비 띠 */
  band: {
    backgroundColor: C.navy,
    paddingHorizontal: 40,
    paddingTop: 26,
    paddingBottom: 22,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
  },
  stripe: { height: 4, backgroundColor: C.accent },
  logoTile: { backgroundColor: "#ffffff", borderRadius: 4, padding: 4, marginBottom: 10, alignSelf: "flex-start" },
  logo: { maxWidth: 150, maxHeight: 40, objectFit: "contain", objectPosition: "left" },
  title: { fontSize: 26, fontFamily: "Helvetica-Bold", letterSpacing: 4, color: "#ffffff" },
  titleSub: { marginTop: 4, color: C.accentLight, fontSize: 9, letterSpacing: 1 },
  seller: { textAlign: "right", color: "#cbd5e1", maxWidth: 230, gap: 2 },
  sellerName: { fontSize: 12, fontFamily: "Helvetica-Bold", color: "#ffffff", marginBottom: 2 },
  body: { paddingHorizontal: 40, paddingTop: 22 },
  /* 받는 사람 · 견적 정보 */
  infoRow: { flexDirection: "row", gap: 14, marginBottom: 18 },
  box: {
    flex: 1,
    backgroundColor: C.tint,
    borderLeft: `3pt solid ${C.navy2}`,
    borderRadius: 3,
    paddingVertical: 9,
    paddingHorizontal: 11,
    gap: 2,
  },
  boxTitle: { fontFamily: "Helvetica-Bold", fontSize: 7.5, color: C.navy2, letterSpacing: 1.2, marginBottom: 3 },
  buyer: { fontFamily: "Helvetica-Bold", fontSize: 11, color: C.navy },
  kv: { flexDirection: "row" },
  kvLabel: { width: 72, color: C.muted },
  kvValue: { flex: 1, fontFamily: "Helvetica-Bold", color: C.navy },
  bold: { fontFamily: "Helvetica-Bold" },
  /* 품목 표 */
  table: { marginBottom: 12, border: `0.75pt solid ${C.border}` },
  th: { flexDirection: "row", backgroundColor: C.navy, color: "#ffffff", fontFamily: "Helvetica-Bold", fontSize: 8, letterSpacing: 0.3 },
  tr: { flexDirection: "row", borderTop: `0.5pt solid ${C.border}` },
  cell: { paddingVertical: 7, paddingHorizontal: 7 },
  cNo: { width: "6%" },
  cDesc: { width: "49%" },
  cQty: { width: "13%", textAlign: "right" },
  cPrice: { width: "16%", textAlign: "right" },
  cAmt: { width: "16%", textAlign: "right" },
  no: { fontFamily: "Helvetica-Bold", color: C.accent },
  desc: { fontFamily: "Helvetica-Bold", color: C.navy, fontSize: 10 },
  specLine: { color: C.muted, marginTop: 2 },
  amt: { fontFamily: "Helvetica-Bold", color: C.navy },
  /* 합계 */
  totalWrap: { flexDirection: "row", justifyContent: "flex-end", marginBottom: 20 },
  total: {
    backgroundColor: C.navy,
    borderRadius: 4,
    paddingVertical: 10,
    paddingHorizontal: 16,
    minWidth: 230,
    borderBottom: `3pt solid ${C.accent}`,
  },
  totalLabel: { color: C.accentLight, fontSize: 8, letterSpacing: 1, textAlign: "right" },
  totalValue: { color: "#ffffff", fontSize: 16, fontFamily: "Helvetica-Bold", textAlign: "right", marginTop: 3 },
  /* 조건 */
  section: { marginBottom: 16 },
  sectionTitle: {
    fontFamily: "Helvetica-Bold",
    fontSize: 8.5,
    color: C.navy,
    letterSpacing: 1.2,
    paddingBottom: 4,
    marginBottom: 4,
    borderBottom: `1.5pt solid ${C.accent}`,
    alignSelf: "flex-start",
  },
  termRow: { flexDirection: "row", paddingVertical: 4, borderBottom: `0.5pt solid ${C.border}` },
  termLabel: { width: 110, fontFamily: "Helvetica-Bold", color: C.navy2 },
  remarks: { backgroundColor: C.zebra, padding: 8, borderRadius: 3 },
  signWrap: { marginTop: 26, flexDirection: "row", justifyContent: "flex-end" },
  sign: { width: 200, borderTop: `1pt solid ${C.navy}`, paddingTop: 5, textAlign: "center", gap: 2 },
  signLabel: { color: C.muted, fontSize: 8 },
  /* 하단 띠 (모든 페이지) */
  footer: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: 34,
    backgroundColor: C.navy,
    borderTop: `2pt solid ${C.accent}`,
    paddingHorizontal: 40,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    color: "#cbd5e1",
    fontSize: 7.5,
  },
});

/**
 * 고객 발송용 영문 견적서 (spec 6-2).
 * 보안 조건: 받는 데이터(QuoteItem)에 단가만 있고 원가·마진은 아예 없다 — BOM 단가, 외주비, 물류비, 원가, 마진율은 표시될 수 없다.
 */
export function QuoteDocument({
  meta,
  items,
  currency,
  logo,
}: {
  meta: QuoteMeta;
  items: QuoteItem[];
  currency: Currency;
  /** 회사 로고 (PNG/JPEG data URL) */
  logo?: string | null;
}) {
  const total = items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
  const money = (n: number) => amount(n, currency);
  const terms: [string, string][] = [
    ["Price Terms", meta.incoterms],
    ["Payment Terms", meta.paymentTerms],
    ["Delivery", meta.delivery],
    ["Validity", `This quotation is valid until ${meta.validUntil}.`],
    ["Currency", CURRENCY_NAME[currency]],
  ];

  return (
    <Document title={`Quotation ${meta.quoteNo}`} author={meta.sellerName}>
      <Page size="A4" style={s.page}>
        <View style={s.band}>
          <View>
            {logo ? (
              <View style={s.logoTile}>
                {/* eslint-disable-next-line jsx-a11y/alt-text -- react-pdf Image에는 alt 속성이 없다 */}
                <Image src={logo} style={s.logo} />
              </View>
            ) : null}
            <Text style={s.title}>QUOTATION</Text>
            <Text style={s.titleSub}>No. {meta.quoteNo}</Text>
          </View>
          <View style={s.seller}>
            <Text style={s.sellerName}>{meta.sellerName}</Text>
            <Text>{meta.sellerAddress}</Text>
            <Text>{meta.sellerContact}</Text>
          </View>
        </View>
        <View style={s.stripe} />

        <View style={s.body}>
          <View style={s.infoRow}>
            <View style={s.box}>
              <Text style={s.boxTitle}>BILL TO</Text>
              <Text style={s.buyer}>{meta.buyerCompany || "-"}</Text>
              {meta.buyerContact ? <Text>Attn: {meta.buyerContact}</Text> : null}
              {meta.buyerCountry ? <Text>{meta.buyerCountry}</Text> : null}
            </View>
            <View style={s.box}>
              <Text style={s.boxTitle}>QUOTATION DETAILS</Text>
              {[
                ["Quotation No.", meta.quoteNo],
                ["Date", meta.date],
                ["Valid Until", meta.validUntil],
                ["Incoterms", meta.incoterms || "-"],
              ].map(([k, v]) => (
                <View key={k} style={s.kv}>
                  <Text style={s.kvLabel}>{k}</Text>
                  <Text style={s.kvValue}>{v}</Text>
                </View>
              ))}
            </View>
          </View>

          <View style={s.table}>
            <View style={s.th}>
              <Text style={[s.cell, s.cNo]}>No.</Text>
              <Text style={[s.cell, s.cDesc]}>Description</Text>
              <Text style={[s.cell, s.cQty]}>Q&apos;ty</Text>
              <Text style={[s.cell, s.cPrice]}>Unit Price ({currency})</Text>
              <Text style={[s.cell, s.cAmt]}>Amount ({currency})</Text>
            </View>
            {items.map((item, i) => (
              <View key={i} style={[s.tr, i % 2 === 1 ? { backgroundColor: C.zebra } : {}]} wrap={false}>
                <Text style={[s.cell, s.cNo, s.no]}>{String(i + 1).padStart(2, "0")}</Text>
                <View style={[s.cell, s.cDesc]}>
                  <Text style={s.desc}>{item.description}</Text>
                  {item.specLines.map((line, j) => (
                    <Text key={j} style={s.specLine}>
                      {line}
                    </Text>
                  ))}
                </View>
                <Text style={[s.cell, s.cQty]}>
                  {item.quantity.toLocaleString("en-US")} {item.unit}
                </Text>
                <Text style={[s.cell, s.cPrice]}>{money(item.unitPrice)}</Text>
                <Text style={[s.cell, s.cAmt, s.amt]}>{money(item.unitPrice * item.quantity)}</Text>
              </View>
            ))}
          </View>

          <View style={s.totalWrap} wrap={false}>
            <View style={s.total}>
              <Text style={s.totalLabel}>TOTAL AMOUNT ({meta.incoterms || "-"})</Text>
              <Text style={s.totalValue}>
                {currency} {money(total)}
              </Text>
            </View>
          </View>

          <View style={s.section} wrap={false}>
            <Text style={s.sectionTitle}>TERMS AND CONDITIONS</Text>
            {terms.map(([label, value]) => (
              <View key={label} style={s.termRow}>
                <Text style={s.termLabel}>{label}</Text>
                <Text style={{ flex: 1 }}>{value || "-"}</Text>
              </View>
            ))}
          </View>

          {meta.notes ? (
            <View style={s.section} wrap={false}>
              <Text style={s.sectionTitle}>REMARKS</Text>
              <Text style={s.remarks}>{meta.notes}</Text>
            </View>
          ) : null}

          <View style={s.signWrap} wrap={false}>
            <View style={s.sign}>
              <Text style={s.signLabel}>Authorized Signature</Text>
              <Text style={s.bold}>{meta.sellerName}</Text>
            </View>
          </View>
        </View>

        <View style={s.footer} fixed>
          <Text>Thank you for your inquiry. We look forward to working with you.</Text>
          <Text render={({ pageNumber, totalPages }) => `${meta.quoteNo} · ${pageNumber} / ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}

/** 브라우저에서 고객 발송용 PDF 생성 (react-pdf는 무거워서 필요할 때만 로드) */
export async function renderQuotePdf(
  meta: QuoteMeta,
  items: QuoteItem[],
  currency: Currency,
  logo: string | null,
): Promise<Blob> {
  const { pdf } = await import("@react-pdf/renderer");
  setupPdfFonts(window.location.origin);
  return pdf(<QuoteDocument meta={meta} items={items} currency={currency} logo={logo} />).toBlob();
}
