import type { ReactNode } from "react";

/** 신규 견적 7단계 진행 표시줄 아이콘 (순서: 문의 입력 → PDF 다운로드) */

const Svg = ({ children, className = "" }: { children: ReactNode; className?: string }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.9}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={`h-5 w-5 ${className}`}
    aria-hidden
  >
    {children}
  </svg>
);

/** 1. 문의 입력 — 연필 */
const Pencil = () => (
  <Svg className="text-amber-500">
    <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z" />
    <path d="m14.5 5.5 3 3" />
  </Svg>
);

/** 2. AI 사양 분석 — 돋보기 */
const Search = () => (
  <Svg className="text-sky-600">
    <circle cx="11" cy="11" r="6.5" />
    <path d="m20 20-4.2-4.2" />
  </Svg>
);

/** 3. 누락 정보 확인 — 물음표 */
const Question = () => (
  <Svg className="text-orange-500">
    <circle cx="12" cy="12" r="9" />
    <path d="M9.6 9.3a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.3-2.4 3.8" />
    <path d="M12 17.3h.01" strokeWidth={2.6} />
  </Svg>
);

/** 4. 원가표 불러오기 — 스프레드시트 (초록 시트) */
const Sheet = () => (
  <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden>
    <rect x="3" y="3" width="18" height="18" rx="2.5" fill="#16a34a" />
    <path d="M3 9h18M3 15h18M9 3v18" stroke="#fff" strokeWidth={1.5} />
  </svg>
);

/** 5. 원가 · 단가 계산 — 달러 */
const Dollar = () => (
  <Svg className="text-emerald-600">
    <circle cx="12" cy="12" r="9" />
    <path d="M14.8 9.2c-.4-.9-1.5-1.5-2.8-1.5-1.6 0-2.8.8-2.8 2s1.2 1.7 2.8 2.1 2.8.9 2.8 2.2-1.2 2.1-2.8 2.1c-1.4 0-2.5-.6-2.9-1.6" />
    <path d="M12 6v1.7M12 16.1v1.9" />
  </Svg>
);

/** 6. 견적서 확인 — 문서 */
const Doc = () => (
  <Svg className="text-blue-700">
    <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z" />
    <path d="M14 3v5h5M9 13h6M9 17h4" />
  </Svg>
);

/** 7. PDF 다운로드 — 빨간 PDF 문서 */
const Pdf = () => (
  <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden>
    <path d="M6 2h8.5L20 7.5V20a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Z" fill="#dc2626" />
    <path d="M14.5 2v5.5H20" fill="#fca5a5" />
    <text x="12" y="17.6" textAnchor="middle" fontSize="6.4" fontWeight="800" fill="#fff" fontFamily="Arial, sans-serif">
      PDF
    </text>
  </svg>
);

export const STEP_ICONS = [Pencil, Search, Question, Sheet, Dollar, Doc, Pdf];
