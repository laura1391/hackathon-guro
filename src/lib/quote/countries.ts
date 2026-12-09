/**
 * 견적 이력 나라별 폴더 — 바이어 국가로 자동 분류 (DB 없이 쓰는 순수 함수, 화면 · 서버 공용)
 */

export type QuoteCountry = {
  id: string;
  /** 표시 이름 (예: 필리핀) */
  name: string;
  /** ISO 국가 코드 (국기 표시용, 예: PH) */
  code: string;
  /** 자동 분류용 다른 이름 (예: Philippines, PH) */
  aliases: string[];
};

/** 미분류 폴더 id (DB에 없는 가상 폴더) */
export const UNASSIGNED = "__unassigned";

const norm = (s: string) =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/^the\s+/, "")
    .replace(/[\s.'’_-]+/g, "");

/** 이 폴더를 가리키는 이름들 (정규화) */
function keysOf(c: QuoteCountry): Set<string> {
  return new Set([c.name, c.code, ...c.aliases].map(norm).filter(Boolean));
}

/**
 * 바이어 국가 문자열로 폴더 찾기. "Manila, Philippines"처럼 도시가 붙어 있어도
 * 쉼표 · 괄호 · 슬래시로 나눈 조각 중 하나가 폴더 이름 · 별칭과 같으면 찾는다.
 */
export function matchCountry(buyerCountry: string, countries: QuoteCountry[]): QuoteCountry | null {
  const whole = norm(buyerCountry);
  if (!whole) return null;
  const parts = [whole, ...buyerCountry.split(/[,()/|·]+/).map(norm).filter(Boolean)];
  for (const c of countries) {
    const keys = keysOf(c);
    if (parts.some((p) => keys.has(p))) return c;
  }
  return null;
}

/** 견적이 들어갈 폴더 id: 직접 지정한 폴더가 우선, 없으면 바이어 국가로 자동, 그래도 없으면 미분류 */
export function folderOf(q: { countryId: string | null; buyerCountry: string }, countries: QuoteCountry[]): string {
  if (q.countryId && countries.some((c) => c.id === q.countryId)) return q.countryId;
  return matchCountry(q.buyerCountry, countries)?.id ?? UNASSIGNED;
}

/** ISO 코드 → 국기 이모지 (코드가 없거나 잘못되면 빈 문자열) */
export function flagOf(code: string): string {
  const c = code.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(c)) return "";
  return String.fromCodePoint(...[...c].map((ch) => 0x1f1e6 + ch.charCodeAt(0) - 65));
}

/** 나라를 추가할 때 이름을 넣으면 코드 · 영문 별칭을 미리 채워 주는 목록 (사용자가 고칠 수 있음) */
export const COUNTRY_SUGGESTIONS: { name: string; code: string; aliases: string[] }[] = [
  { name: "필리핀", code: "PH", aliases: ["Philippines", "Republic of the Philippines", "PHL"] },
  { name: "중국", code: "CN", aliases: ["China", "PRC", "People's Republic of China", "CHN", "中国"] },
  { name: "미국", code: "US", aliases: ["USA", "United States", "United States of America", "U.S.", "America"] },
  { name: "베트남", code: "VN", aliases: ["Vietnam", "Viet Nam", "VNM"] },
  { name: "인도네시아", code: "ID", aliases: ["Indonesia", "IDN"] },
  { name: "태국", code: "TH", aliases: ["Thailand", "THA"] },
  { name: "말레이시아", code: "MY", aliases: ["Malaysia", "MYS"] },
  { name: "싱가포르", code: "SG", aliases: ["Singapore", "SGP"] },
  { name: "인도", code: "IN", aliases: ["India", "IND"] },
  { name: "일본", code: "JP", aliases: ["Japan", "JPN", "日本"] },
  { name: "대만", code: "TW", aliases: ["Taiwan", "TWN", "台灣"] },
  { name: "호주", code: "AU", aliases: ["Australia", "AUS"] },
  { name: "캐나다", code: "CA", aliases: ["Canada", "CAN"] },
  { name: "멕시코", code: "MX", aliases: ["Mexico", "MEX"] },
  { name: "브라질", code: "BR", aliases: ["Brazil", "BRA"] },
  { name: "칠레", code: "CL", aliases: ["Chile", "CHL"] },
  { name: "페루", code: "PE", aliases: ["Peru", "PER"] },
  { name: "사우디아라비아", code: "SA", aliases: ["Saudi Arabia", "KSA", "SAU"] },
  { name: "아랍에미리트", code: "AE", aliases: ["United Arab Emirates", "UAE", "ARE"] },
  { name: "카타르", code: "QA", aliases: ["Qatar", "QAT"] },
  { name: "이집트", code: "EG", aliases: ["Egypt", "EGY"] },
  { name: "남아프리카공화국", code: "ZA", aliases: ["South Africa", "RSA", "ZAF"] },
  { name: "나이지리아", code: "NG", aliases: ["Nigeria", "NGA"] },
  { name: "케냐", code: "KE", aliases: ["Kenya", "KEN"] },
  { name: "영국", code: "GB", aliases: ["United Kingdom", "UK", "Great Britain", "England", "GBR"] },
  { name: "독일", code: "DE", aliases: ["Germany", "DEU"] },
  { name: "프랑스", code: "FR", aliases: ["France", "FRA"] },
  { name: "스페인", code: "ES", aliases: ["Spain", "ESP"] },
  { name: "튀르키예", code: "TR", aliases: ["Turkey", "Türkiye", "Turkiye", "TUR"] },
  { name: "몽골", code: "MN", aliases: ["Mongolia", "MNG"] },
  { name: "방글라데시", code: "BD", aliases: ["Bangladesh", "BGD"] },
  { name: "파키스탄", code: "PK", aliases: ["Pakistan", "PAK"] },
  { name: "대한민국", code: "KR", aliases: ["Korea", "South Korea", "Republic of Korea", "KOR", "한국"] },
];

/** 이름(한글 · 영문 · 코드)으로 추천 항목 찾기 */
export function suggestCountry(input: string) {
  const n = norm(input);
  if (!n) return null;
  return COUNTRY_SUGGESTIONS.find((s) => [s.name, s.code, ...s.aliases].some((k) => norm(k) === n)) ?? null;
}
