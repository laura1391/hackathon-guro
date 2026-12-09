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

const s = StyleSheet.create({
  page: { padding: 40, fontSize: 9, fontFamily: "Helvetica", color: "#18181b" },
  header: { flexDirection: "row", justifyContent: "space-between", marginBottom: 24 },
  title: { fontSize: 22, fontFamily: "Helvetica-Bold", letterSpacing: 2 },
  brand: { gap: 8 },
  logo: { maxWidth: 160, maxHeight: 48, objectFit: "contain", objectPosition: "left" },
  seller: { textAlign: "right", lineHeight: 1.4 },
  sellerName: { fontSize: 11, fontFamily: "Helvetica-Bold" },
  infoRow: { flexDirection: "row", gap: 16, marginBottom: 16 },
  box: { flex: 1, border: "1pt solid #d4d4d8", padding: 8, lineHeight: 1.5 },
  boxTitle: { fontFamily: "Helvetica-Bold", fontSize: 8, color: "#52525b", marginBottom: 4 },
  bold: { fontFamily: "Helvetica-Bold" },
  table: { border: "1pt solid #a1a1aa", marginBottom: 16 },
  th: { flexDirection: "row", backgroundColor: "#f4f4f5", borderBottom: "1pt solid #a1a1aa", fontFamily: "Helvetica-Bold" },
  tr: { flexDirection: "row", borderBottom: "0.5pt solid #e4e4e7" },
  cell: { padding: 6 },
  cNo: { width: "6%" },
  cDesc: { width: "49%" },
  cQty: { width: "13%", textAlign: "right" },
  cPrice: { width: "16%", textAlign: "right" },
  cAmt: { width: "16%", textAlign: "right" },
  specLine: { color: "#52525b", marginTop: 2 },
  totalRow: { flexDirection: "row", justifyContent: "flex-end", padding: 6, backgroundColor: "#f4f4f5" },
  terms: { lineHeight: 1.6, marginBottom: 16 },
  termRow: { flexDirection: "row" },
  termLabel: { width: 110, fontFamily: "Helvetica-Bold" },
  footer: { marginTop: 32, flexDirection: "row", justifyContent: "flex-end" },
  sign: { width: 200, borderTop: "1pt solid #18181b", paddingTop: 4, textAlign: "center" },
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
        <View style={s.header}>
          <View style={s.brand}>
            {/* eslint-disable-next-line jsx-a11y/alt-text -- react-pdf Image에는 alt 속성이 없다 */}
            {logo ? <Image src={logo} style={s.logo} /> : null}
            <Text style={s.title}>QUOTATION</Text>
          </View>
          <View style={s.seller}>
            <Text style={s.sellerName}>{meta.sellerName}</Text>
            <Text>{meta.sellerAddress}</Text>
            <Text>{meta.sellerContact}</Text>
          </View>
        </View>

        <View style={s.infoRow}>
          <View style={s.box}>
            <Text style={s.boxTitle}>TO</Text>
            <Text style={s.bold}>{meta.buyerCompany || "-"}</Text>
            {meta.buyerContact ? <Text>Attn: {meta.buyerContact}</Text> : null}
            {meta.buyerCountry ? <Text>{meta.buyerCountry}</Text> : null}
          </View>
          <View style={s.box}>
            <Text style={s.boxTitle}>QUOTATION DETAILS</Text>
            <Text>Quotation No.: {meta.quoteNo}</Text>
            <Text>Date: {meta.date}</Text>
            <Text>Valid Until: {meta.validUntil}</Text>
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
            <View key={i} style={s.tr} wrap={false}>
              <Text style={[s.cell, s.cNo]}>{i + 1}</Text>
              <View style={[s.cell, s.cDesc]}>
                <Text style={s.bold}>{item.description}</Text>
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
              <Text style={[s.cell, s.cAmt]}>{money(item.unitPrice * item.quantity)}</Text>
            </View>
          ))}
          <View style={s.totalRow}>
            <Text style={s.bold}>
              TOTAL ({meta.incoterms || "-"}): {currency} {money(total)}
            </Text>
          </View>
        </View>

        <View style={s.terms}>
          <Text style={[s.boxTitle, { marginBottom: 6 }]}>TERMS AND CONDITIONS</Text>
          {terms.map(([label, value]) => (
            <View key={label} style={s.termRow}>
              <Text style={s.termLabel}>{label}</Text>
              <Text style={{ flex: 1 }}>{value || "-"}</Text>
            </View>
          ))}
        </View>

        {meta.notes ? (
          <View style={s.terms}>
            <Text style={[s.boxTitle, { marginBottom: 6 }]}>REMARKS</Text>
            <Text>{meta.notes}</Text>
          </View>
        ) : null}

        <View style={s.footer}>
          <View style={s.sign}>
            <Text>Authorized Signature</Text>
            <Text style={s.bold}>{meta.sellerName}</Text>
          </View>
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
