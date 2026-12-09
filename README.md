# TradeMate AI

해외 바이어 문의를 AI로 분석해 견적서 작성까지 한 화면에서 진행합니다.

| 화면 | 경로 | 내용 |
| --- | --- | --- |
| 대시보드 | `/` | 신규 견적 작성, 견적 작성 건수, 최근 견적 목록, 월별 작성 건수, 최근 견적 진행 현황(저장 → 승인 → PDF 발행 · 유효기간), 원가표 관리 바로가기 |
| 신규 견적 작성 | `/quotes/new` | 7단계 (아래) |
| 견적 이력 | `/quotes` | 견적번호 · 바이어 · 제품 · 수량 · 금액 · 작성일 · PDF 다운로드, 상세 · 비교 |
| 제품별 원가표 | `/cost-tables` | 제품 목록 · 사양 · 원가 항목별 단가, 수정 · 복사 · 신규 등록 · Excel 업로드 |

신규 견적 7단계: 1. 바이어 문의 입력 → 2. AI 제품 사양 분석 결과 확인(직접 수정) → 3. 견적 누락 정보 확인
(체크리스트 · 바로 입력 · 영문 회신/추가 문의 이메일) → 4. 제품별 원가표 불러오기 → 5. 원가 수정 및 자동 계산
(단가 · 마진 산출 · 최종 금액 승인) → 6. 영문 견적서 내용 확인(회사 정보 · 로고 · 미리보기) → 7. PDF 생성 및 다운로드

디자인: 좌측 사이드바 + 상단 페이지 제목, 네이비 · 화이트 · 라이트 그레이, 완료는 초록 · 누락/확인 필요는 주황.
배경은 흐리게 회전하는 지구와 우주(캔버스, `src/components/layout/SpaceBackground.tsx`) — '동작 줄이기' 설정이면 정지 화면.

**원가표 관리** (`/cost-tables`): 제품·사양별 기준 원가표를 DB에 저장하고 수정·복사·삭제, Excel 붙여넣기/업로드(.xlsx·.csv)로
가져오기(열 매핑 → 미리보기 → 확인 후 저장), 통화 설정, 마지막 수정일과 변경 이력을 관리합니다.
견적에서 수정한 원가는 그 견적에만 적용되며, 기준 원가표는 변경 내용을 확인하고 승인해야만 업데이트됩니다.

**견적 이력** (`/quotes`): 견적서를 다운로드하거나 "이력에 저장"하면 견적 번호·바이어·제품·수량·적용 원가·환율·마진·단가·총액과
고객용 PDF가 저장됩니다. 상세 화면에서 불러오기 / 복사해서 새 견적 / 저장된 PDF 다운로드 / 사내용 PDF 재생성 /
**현재 원가와 비교**(항목별 원가 변동, 같은 단가일 때 마진 변동, 같은 마진 정책일 때 단가)를 할 수 있습니다.
견적 이력은 **나라별 폴더**(기본: 필리핀 · 중국 · 미국, `+ 나라 추가`로 늘림)로 나뉩니다. 견적서의 바이어 국가가 폴더의 이름 · 국가 코드 · 별칭
(예: Philippines, PH)과 같으면 자동 분류되고, 맞는 폴더가 없으면 '미분류'에 들어갑니다. 견적 상세에서 폴더를 직접 지정할 수도 있습니다
(`src/lib/quote/countries.ts`). 폴더를 지워도 견적은 지워지지 않습니다.
저장된 견적은 당시 원가·환율을 그대로 보존하며 원가표를 바꿔도 변하지 않습니다.

> 기본으로 들어 있는 원가표는 시연용 샘플(가상 금액)입니다: `src/lib/quote/seed-data.ts` → `npm run db:seed`

Next.js 16 (App Router) · TypeScript · Tailwind CSS v4 · Claude API · Prisma 7 (Postgres / Supabase)

## 시작하기

```bash
npm install            # postinstall에서 prisma generate 자동 실행
cp .env.example .env   # 처음 한 번 — ANTHROPIC_API_KEY, DATABASE_URL, DIRECT_URL 입력
npm run db:migrate     # 마이그레이션 적용 + Client 생성
npm run db:seed        # 샘플 원가표 등록 (이미 있는 이름은 건너뜀)
npm run dev            # http://localhost:3000
```

## 스크립트

| 명령 | 설명 |
| --- | --- |
| `npm run dev` | 개발 서버 |
| `npm run build` / `npm start` | 프로덕션 빌드 / 실행 |
| `npm run lint` / `npm run typecheck` | ESLint / 타입 검사 |
| `npm run db:migrate` | 스키마 변경 → 마이그레이션 생성·적용 + Client 재생성 |
| `npm run db:generate` | Prisma Client만 재생성 |
| `npm run db:push` | 마이그레이션 없이 스키마를 DB에 바로 반영 (빠른 프로토타이핑) |
| `npm run db:seed` | `prisma/seed.ts` 실행 |
| `npm run db:studio` | Prisma Studio (DB GUI) |
| `npm run db:reset` | DB 초기화 후 마이그레이션 + 시드 재적용 |

## 구조

```
prisma/
  schema.prisma        # 데이터 모델
  seed.ts              # 시드 스크립트
  migrations/
prisma.config.ts       # Prisma 설정 (DATABASE_URL, seed 등)
src/
  app/                 # 라우트 (page.tsx, actions.ts: AI Server Action)
  components/trademate/ # 단계별 화면 (Workflow.tsx가 전체 상태 관리)
  lib/rfq/             # 분석 스키마(zod) · Claude 호출 (사양 추출, 이메일 생성)
  app/cost-tables/     # 원가표 관리 화면 + Server Actions
  components/costs/    # 원가 항목 표 · Excel 가져오기 · 원가표 관리
  app/quotes/          # 견적 이력 화면 + Server Actions, new/ = 신규 견적 작성
  components/layout/   # 사이드바 · 페이지 틀 · 우주 배경
  components/quotes/   # 견적 이력 목록 · 상세 · 현재 원가 비교
  lib/quote/           # 원가표 저장(templates.ts) · 매칭 · 변경 비교 · Excel 파싱 · 원가/단가 계산 · 엑셀 방식 차액 계산(excel-calc.ts) · PDF 견적서
  lib/prisma.ts        # PrismaClient 싱글톤 (서버 전용)
  generated/prisma/    # 생성된 Prisma Client (git 제외)
```

## 참고

- 배포 환경(Vercel)에 `ANTHROPIC_API_KEY`, `DATABASE_URL`(Supabase transaction pooler, `:6543?pgbouncer=true`),
  `DIRECT_URL`(마이그레이션용 `:5432`)을 등록해야 합니다. 스키마를 바꾸면 로컬에서 `npm run db:migrate`로 같은 DB에 적용하세요.
- 원가 계산: BOM = 수량 × 단가, 대당 비용은 × 제품 수량, 선적 건당 비용(물류비 등)은 그대로 합산.
  단가 산정: Gross Margin `원가 ÷ (1 − 마진율)` 또는 Markup `원가 × (1 + 가산율)` 또는 회사 엑셀 방식(차액) 중 선택.
- 회사 엑셀 방식 (5단계 "회사 엑셀 방식 견적 계산표", `src/lib/quote/excel-calc.ts`):
  `차액 = USD 기준 금액 − 재료비 − 포장비 − 물류비 − 외주비`, `재료비 비율 = 재료비 ÷ USD 기준 금액`, `차액 합계 = 단위당 차액 × 수량`.
  기준 금액은 제품마다 "USD 단가 × 환율" 또는 "원화 직접 입력" 중 선택합니다 (원화 입력값에는 환율을 다시 곱하지 않습니다).
  재료비 = BOM 자재비 + 기타 비용, 외주비 = 권선 외주비, 선적 건당 비용은 수량으로 나눈 1대당 금액. 견적 원가 항목에서 가져오며
  견적에서 고친 원가는 기준 원가표를 바꾸지 않습니다 (원가표는 '기준 원가표 업데이트' 승인 시에만 저장).
  계산은 소수까지 그대로 하고 표시할 때만 반올림합니다 (엑셀과 같은 방식). 환율 1,150~1,350원 비교표를 함께 보여 주며,
  사내 원가 계산서 PDF에도 같은 표가 들어갑니다. 고객 견적서에는 단가·총액만 들어갑니다.
- 인코텀즈별 비용 범위: 물류비 항목마다 구간(국내 운송 / 수출 통관·선적항 / 해상·항공 운임 / 적하보험 / 도착지 비용)을
  지정하면 인코텀즈(EXW·FOB·CFR·CIF·DAP·DDP 등)에 따라 판매자 부담 구간만 원가에 넣습니다 (`src/lib/quote/incoterms.ts`).
  필요한 구간의 금액이 없으면 0원 빈 줄과 경고를 띄우고, 금액은 임의로 추정하지 않습니다.
- 문의 입력: 본문 붙여넣기 외에 파일 업로드 지원. RFQ PDF는 AI가 직접 읽고(최대 3개·합계 3MB),
  Excel(.xlsx)·CSV·텍스트·이메일(.eml)은 내용을 입력란에 붙여 확인 후 분석합니다.
- 영문 이메일 5종: 접수 회신 / 누락 사양 추가 문의 / 가격·납기 확인 회신 / 견적서 첨부 안내 / 일반 회신.
  가격이 들어가는 두 종류는 4단계 승인 후 사용 가능하며, 없는 가격·납기는 지어내지 않고 자리표시자로 남깁니다.
- 견적 통화는 USD/KRW 중 선택 (단가 올림 단위: 1달러 / 1,000원), 환율은 직접 입력.
- PDF: 고객 발송용 영문 견적서(원가·마진 미포함)와 사내 관리용 원가 검토서(한글, 원가 구성·마진·결재란)를 따로 만듭니다.
  사내용 PDF 글꼴은 `public/fonts`의 나눔고딕(SIL OFL)입니다.
  회사 정보와 로고(PNG/JPEG, 300KB 이하)는 견적서 단계에서 입력하며 브라우저에 기본값으로 저장됩니다.
  PDF는 미리보기에서 내용을 확인한 뒤 다운로드하며, 파일명은 `바이어_Quotation_YYYYMMDD.pdf` /
  `바이어_Internal_Cost_Sheet_YYYYMMDD.pdf` 형식으로 자동 생성됩니다.
- `next.config.ts`에 `cacheComponents`가 켜져 있습니다. 서버 컴포넌트에서 DB를 조회할 때는 `await connection()` + `<Suspense>`로 감싸거나 `"use cache"`를 사용하세요.
