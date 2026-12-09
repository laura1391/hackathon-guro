import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { formatMoney } from "./calc";
import { formatRatio, formatRatioPct, formatWon } from "./excel-calc";
import { KOREAN_FONT, setupPdfFonts } from "./pdf-fonts";
import type { InternalExcel, InternalProduct, InternalReport } from "./report";

/**
 * 사내 관리용 원가 계산서 (spec 6-1 Internal Cost Sheet).
 * 원가 구성, 인코텀즈 반영 범위, 마진, 기준 원가표 대비 변경 내역, 원가 누락 경고를 담는다. 외부 발송 금지.
 */

const s = StyleSheet.create({
  page: { padding: 28, paddingBottom: 40, fontSize: 7.5, fontFamily: KOREAN_FONT, color: "#18181b" },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 10 },
  title: { fontSize: 16, lineHeight: 1.3, fontWeight: "bold" },
  confidential: {
    marginTop: 3,
    alignSelf: "flex-start",
    color: "#b91c1c",
    border: "1pt solid #b91c1c",
    paddingVertical: 2,
    paddingHorizontal: 6,
    fontWeight: "bold",
  },
  headRight: { textAlign: "right", fontSize: 7.5, lineHeight: 1.25 },
  bold: { fontWeight: "bold" },
  muted: { color: "#71717a" },
  summary: { flexDirection: "row", gap: 8, marginBottom: 10 },
  box: { flex: 1, border: "0.75pt solid #d4d4d8", padding: 6, fontSize: 7.5, lineHeight: 1.25 },
  boxTitle: { fontWeight: "bold", fontSize: 7, color: "#52525b", marginBottom: 3 },
  kv: { flexDirection: "row", marginBottom: 1.5 },
  k: { width: 62, color: "#52525b" },
  v: { flex: 1 },
  big: { fontSize: 11, lineHeight: 1.25, fontWeight: "bold" },
  product: { marginBottom: 12 },
  productHead: { flexDirection: "row", justifyContent: "space-between", backgroundColor: "#f4f4f5", padding: 5, fontSize: 7.5, lineHeight: 1.25 },
  productTitle: { fontSize: 9.5, lineHeight: 1.25, fontWeight: "bold" },
  table: { borderLeft: "0.5pt solid #d4d4d8", borderRight: "0.5pt solid #d4d4d8", fontSize: 7.5, lineHeight: 1.25 },
  th: { flexDirection: "row", backgroundColor: "#fafafa", borderBottom: "0.75pt solid #a1a1aa", fontWeight: "bold" },
  tr: { flexDirection: "row", borderBottom: "0.5pt solid #e4e4e7" },
  excluded: { color: "#a1a1aa", backgroundColor: "#fafafa" },
  subtotal: { flexDirection: "row", backgroundColor: "#f4f4f5", borderBottom: "0.5pt solid #d4d4d8", fontWeight: "bold" },
  cell: { paddingVertical: 2.5, paddingHorizontal: 3 },
  cCat: { width: "9%" },
  cName: { width: "17%" },
  cSpec: { width: "17%" },
  cQty: { width: "6%", textAlign: "right" },
  cUnit: { width: "5%" },
  cCost: { width: "10%", textAlign: "right" },
  cBasis: { width: "7%" },
  cStage: { width: "9%" },
  cPer: { width: "10%", textAlign: "right" },
  cOrder: { width: "10%", textAlign: "right" },
  bottom: { flexDirection: "row", gap: 8, marginTop: 6 },
  warn: { color: "#c2410c", marginBottom: 1.5 },
  sign: { flexDirection: "row", justifyContent: "flex-end", marginTop: 6 },
  signCell: { width: 70, border: "0.75pt solid #a1a1aa", marginLeft: -0.75 },
  signHead: { textAlign: "center", backgroundColor: "#f4f4f5", paddingVertical: 2, borderBottom: "0.75pt solid #a1a1aa" },
  signBody: { height: 34 },
  simBox: { marginTop: 6, border: "0.75pt solid #d4d4d8", padding: 6, lineHeight: 1.25 },
  footer: { position: "absolute", bottom: 16, left: 28, right: 28, fontSize: 7, textAlign: "right", color: "#a1a1aa" },
});

const num = (n: number) => (Number.isInteger(n) ? n.toLocaleString("ko-KR") : n.toLocaleString("ko-KR", { maximumFractionDigits: 3 }));
const dateTime = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString("ko-KR", { year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })
    : "미승인";

function KV({ k, v }: { k: string; v: string }) {
  return (
    <View style={s.kv}>
      <Text style={s.k}>{k}</Text>
      <Text style={s.v}>{v || "-"}</Text>
    </View>
  );
}

function ProductSection({ p, index, report }: { p: InternalProduct; index: number; report: InternalReport }) {
  const cost = (n: number) => formatMoney(n, p.costCurrency);
  const quote = (n: number) => formatMoney(n, report.quoteCurrency);
  const c = p.calc;
  const categories = [...new Set(p.lines.map((l) => l.category))];

  return (
    <View style={s.product}>
      <View style={s.productHead} wrap={false}>
        <View>
          <Text style={s.productTitle}>
            {report.products.length > 1 ? `제품 ${index + 1}. ` : ""}
            {p.title} × {num(p.quantity)}대
          </Text>
          <Text style={s.muted}>{p.specSummary || "사양 정보 없음"}</Text>
        </View>
        <View style={{ textAlign: "right" }}>
          <Text>
            기준 원가표: {p.templateName ?? "없음 (직접 입력)"}
            {p.templateUpdatedAt ? ` · 수정일 ${dateTime(p.templateUpdatedAt)}` : ""}
          </Text>
          <Text style={p.changedFromTemplate > 0 ? { color: "#c2410c" } : s.muted}>
            {p.templateName
              ? p.changedFromTemplate > 0
                ? `이 견적에서 기준 대비 ${p.changedFromTemplate}건 수정 (기준 원가표는 변경되지 않음)`
                : "기준 원가표와 동일"
              : ""}
          </Text>
        </View>
      </View>

      <View style={s.table}>
        <View style={s.th} fixed>
          <Text style={[s.cell, s.cCat]}>구분</Text>
          <Text style={[s.cell, s.cName]}>항목</Text>
          <Text style={[s.cell, s.cSpec]}>사양</Text>
          <Text style={[s.cell, s.cQty]}>수량</Text>
          <Text style={[s.cell, s.cUnit]}>단위</Text>
          <Text style={[s.cell, s.cCost]}>단가 ({p.costCurrency})</Text>
          <Text style={[s.cell, s.cBasis]}>기준</Text>
          <Text style={[s.cell, s.cStage]}>물류 구간</Text>
          <Text style={[s.cell, s.cPer]}>1대당</Text>
          <Text style={[s.cell, s.cOrder]}>주문 전체</Text>
        </View>
        {categories.map((cat) => {
          const sub = p.categories.find((x) => x.label === cat)!;
          return (
            <View key={cat}>
              {p.lines
                .filter((l) => l.category === cat)
                .map((l, j) => (
                  <View key={j} style={l.included ? s.tr : [s.tr, s.excluded]} wrap={false}>
                    <Text style={[s.cell, s.cCat]}>{j === 0 ? cat : ""}</Text>
                    <Text style={[s.cell, s.cName]}>{l.name || "(이름 없음)"}</Text>
                    <Text style={[s.cell, s.cSpec]}>{l.spec}</Text>
                    <Text style={[s.cell, s.cQty]}>{num(l.qty)}</Text>
                    <Text style={[s.cell, s.cUnit]}>{l.unit}</Text>
                    <Text style={[s.cell, s.cCost]}>{cost(l.unitCost)}</Text>
                    <Text style={[s.cell, s.cBasis]}>{l.basis}</Text>
                    <Text style={[s.cell, s.cStage]}>{l.stage ?? ""}</Text>
                    <Text style={[s.cell, s.cPer]}>{l.included ? cost(l.perUnit) : "제외"}</Text>
                    <Text style={[s.cell, s.cOrder]}>{l.included ? cost(l.orderTotal) : `바이어 부담`}</Text>
                  </View>
                ))}
              <View style={s.subtotal} wrap={false}>
                <Text style={[s.cell, { width: "80%" }]}>{cat} 소계</Text>
                <Text style={[s.cell, s.cPer]}>{cost(sub.perUnit)}</Text>
                <Text style={[s.cell, s.cOrder]}>{cost(sub.order)}</Text>
              </View>
            </View>
          );
        })}
        <View style={[s.subtotal, { backgroundColor: "#e4e4e7" }]} wrap={false} minPresenceAhead={90}>
          <Text style={[s.cell, { width: "80%" }]}>
            총원가{c.excludedOrder > 0 ? ` (인코텀즈 범위 밖 물류비 ${cost(c.excludedOrder)} 제외)` : ""}
          </Text>
          <Text style={[s.cell, s.cPer]}>{cost(c.unitCost)}</Text>
          <Text style={[s.cell, s.cOrder]}>{cost(c.orderCost)}</Text>
        </View>
      </View>

      <View style={s.bottom} wrap={false}>
        <View style={s.box}>
          <Text style={s.boxTitle}>단가 산정</Text>
          <KV k="산정 방식" v={c.isOverridden ? "단가 직접 입력" : p.pricingMethod} />
          {p.pricingKey === "excel" ? (
            <KV k="기준 금액" v="아래 「회사 엑셀 방식 차액 계산」 표 참고" />
          ) : (
            <KV k={p.pricingKey === "markup" ? "목표 가산율" : "목표 마진율"} v={`${num(p.pricingPct)}%`} />
          )}
          <KV k="1대당 원가" v={`${quote(c.unitCostQuote)}${report.quoteCurrency !== p.costCurrency ? ` (${cost(c.unitCost)})` : ""}`} />
          <KV k="견적 단가" v={quote(c.unitPrice)} />
          <KV k="총 견적금액" v={`${quote(c.total)} (단가 × ${num(p.quantity)}대)`} />
        </View>
        <View style={s.box}>
          <Text style={s.boxTitle}>마진 (원화 기준)</Text>
          <KV k="1대당 마진" v={formatMoney(c.marginKrwPerUnit, "KRW")} />
          <KV k="주문 전체 마진" v={formatMoney(c.marginKrwPerUnit * Math.max(p.quantity, 1), "KRW")} />
          <KV k="마진율" v={`${c.marginPct.toFixed(1)}% (판매가 기준)`} />
          <KV k="가산율" v={`${c.markupPct.toFixed(1)}% (원가 기준)`} />
        </View>
        <View style={[s.box, { flex: 1.4 }]}>
          <Text style={s.boxTitle}>원가 누락 · 확인 사항</Text>
          {p.warnings.length === 0 ? (
            <Text style={s.muted}>없음</Text>
          ) : (
            p.warnings.map((w, k) => (
              <Text key={k} style={s.warn}>
                · {w}
              </Text>
            ))
          )}
        </View>
      </View>
    </View>
  );
}

const xw = { name: "18%", qty: "5%", money: "9%", base: "12%", ratio: "7%", diff: "11%", total: "11%" };

/** spec 10: 회사 엑셀 방식 차액 계산 — 화면 표와 같은 열 구성. 계산은 excel-calc.ts, 반올림은 표시 때만. */
function ExcelSection({ x }: { x: InternalExcel }) {
  const W = (w: string, right = true) => [s.cell, { width: w, textAlign: right ? ("right" as const) : ("left" as const) }];
  return (
    <View style={s.product} wrap={false}>
      <View style={s.productHead}>
        <Text style={s.productTitle}>회사 엑셀 방식 차액 계산</Text>
        <Text>
          환율 1 USD = {num(x.krwPerUsd)} KRW · 차액 = 기준 금액 - 재료비 - 포장비 - 물류비 - 외주비 · 금액 단위 원
        </Text>
      </View>
      <View style={s.table}>
        <View style={s.th}>
          <Text style={W(xw.name, false)}>제품명 / 용량</Text>
          <Text style={W(xw.qty)}>수량</Text>
          <Text style={W(xw.money)}>재료비</Text>
          <Text style={W(xw.money)}>포장비</Text>
          <Text style={W(xw.money)}>물류비</Text>
          <Text style={W(xw.money)}>외주비</Text>
          <Text style={W(xw.base)}>USD 기준 금액(원)</Text>
          <Text style={W(xw.ratio)}>재료비 비율</Text>
          <Text style={W(xw.diff)}>단위당 차액</Text>
          <Text style={W(xw.total)}>차액 합계</Text>
        </View>
        {x.rows.map((r, i) => (
          <View key={i} style={s.tr}>
            <Text style={W(xw.name, false)}>{r.title}</Text>
            <Text style={W(xw.qty)}>{num(r.quantity)}</Text>
            <Text style={W(xw.money)}>{formatWon(r.material)}</Text>
            <Text style={W(xw.money)}>{formatWon(r.packing)}</Text>
            <Text style={W(xw.money)}>{formatWon(r.logistics)}</Text>
            <Text style={W(xw.money)}>{formatWon(r.outsourcing)}</Text>
            <Text style={W(xw.base)}>
              {formatWon(r.baseKrw)}
              {"\n"}
              <Text style={s.muted}>{r.baseLabel}</Text>
            </Text>
            <Text style={W(xw.ratio)}>{r.materialRatio === null ? "-" : formatRatio(r.materialRatio)}</Text>
            <Text style={W(xw.diff)}>{formatWon(r.unitDiff)}</Text>
            <Text style={W(xw.total)}>{formatWon(r.totalDiff)}</Text>
          </View>
        ))}
        <View style={s.subtotal}>
          <Text style={W("82%", false)}>
            합계 · 수량 {num(x.totals.quantity)} · 기준 금액 합계 {formatWon(x.totals.totalBaseKrw)} · 원가 합계 {formatWon(x.totals.totalCost)}
            {x.totals.materialRatio === null ? "" : ` · 전체 재료비 비율 ${formatRatioPct(x.totals.materialRatio)}`}
          </Text>
          <Text style={W("18%")}>전체 차액 합계 {formatWon(x.totals.totalDiff)}</Text>
        </View>
      </View>
      <View style={s.simBox}>
        <Text style={s.boxTitle}>환율별 전체 차액 합계 (원화 직접 입력한 기준 금액은 환율과 무관)</Text>
        <View style={{ flexDirection: "row" }}>
          {x.simulation.map((m) => (
            <Text key={m.krwPerUsd} style={[{ flex: 1 }, m.krwPerUsd === x.krwPerUsd ? s.bold : {}]}>
              {num(m.krwPerUsd)}원: {formatWon(m.totalDiff)}
            </Text>
          ))}
        </View>
      </View>
    </View>
  );
}

export function InternalReportDocument({ report }: { report: InternalReport }) {
  const m = report.meta;
  const quote = (n: number) => formatMoney(n, report.quoteCurrency);
  return (
    <Document title={`원가 계산서 ${m.quoteNo} (Internal Cost Sheet)`} author={m.sellerName}>
      <Page size="A4" orientation="landscape" style={s.page}>
        <View style={s.header}>
          <View>
            <Text style={s.title}>원가 계산서 (Internal Cost Sheet)</Text>
            <Text style={s.confidential}>사내 관리용 · 외부 발송 금지</Text>
          </View>
          <View style={s.headRight}>
            <Text>
              견적번호 <Text style={s.bold}>{m.quoteNo}</Text>
            </Text>
            <Text>작성일 {m.date}</Text>
            <Text>금액 승인 {dateTime(report.approvedAt)}</Text>
          </View>
        </View>

        <View style={s.summary}>
          <View style={s.box}>
            <Text style={s.boxTitle}>거래 정보</Text>
            <KV k="바이어" v={[m.buyerCompany, m.buyerCountry].filter(Boolean).join(", ")} />
            <KV k="담당자" v={m.buyerContact} />
            <KV k="결제 조건" v={m.paymentTerms} />
            <KV k="납기" v={m.delivery} />
            <KV k="유효기간" v={m.validUntil} />
          </View>
          <View style={[s.box, { flex: 1.3 }]}>
            <Text style={s.boxTitle}>계산 기준</Text>
            <KV k="인코텀즈" v={report.incoterms ?? "미정"} />
            <KV k="비용 범위" v={report.scope} />
            <KV k="견적 통화" v={report.quoteCurrency} />
            <KV k="환율" v={`1 USD = ${num(report.krwPerUsd)} KRW`} />
          </View>
          <View style={s.box}>
            <Text style={s.boxTitle}>합계</Text>
            <KV k="견적 총액" v={quote(report.grandTotal)} />
            <KV k="총원가" v={formatMoney(report.grandCostKrw, "KRW")} />
            <KV k="총 마진" v={formatMoney(report.grandMarginKrw, "KRW")} />
            <Text style={[s.big, { marginTop: 2 }]}>마진율 {report.grandMarginPct.toFixed(1)}%</Text>
          </View>
        </View>

        {report.products.map((p, i) => (
          <ProductSection key={i} p={p} index={i} report={report} />
        ))}

        {report.excel && <ExcelSection x={report.excel} />}

        <View style={s.sign} wrap={false}>
          {["담당", "검토", "승인"].map((label) => (
            <View key={label} style={s.signCell}>
              <Text style={s.signHead}>{label}</Text>
              <View style={s.signBody} />
            </View>
          ))}
        </View>

        <Text
          style={s.footer}
          fixed
          render={({ pageNumber, totalPages }) => `TradeMate AI · ${m.quoteNo} · 사내 관리용 · ${pageNumber} / ${totalPages}`}
        />
      </Page>
    </Document>
  );
}

/** 브라우저에서 사내 관리용 PDF 생성 */
export async function renderInternalPdf(report: InternalReport): Promise<Blob> {
  const { pdf } = await import("@react-pdf/renderer");
  setupPdfFonts(window.location.origin);
  return pdf(<InternalReportDocument report={report} />).toBlob();
}
