# TradeMate AI

해외 바이어 문의를 AI로 분석해 견적서 작성까지 한 화면에서 진행합니다.

1. 문의 입력 → 2. AI 사양 추출 · 필수 정보 확인(직접 수정 가능) → 3. 영문 회신/추가 문의 이메일
→ 4. 원가표(BOM) 불러오기 · 원가 수정 → 5. 견적 단가 · 마진 산출 · 승인 → 6. 영문 견적서 PDF

> 원가표는 시연용 샘플(가상 데이터)입니다: `src/lib/quote/cost-tables.ts`

Next.js 16 (App Router) · TypeScript · Tailwind CSS v4 · Claude API · Prisma 7 (SQLite)

## 시작하기

```bash
npm install            # postinstall에서 prisma generate 자동 실행
cp .env.example .env   # 처음 한 번 — ANTHROPIC_API_KEY 입력
npm run db:migrate     # DB 생성 + 마이그레이션 적용
npm run db:seed        # (선택) 샘플 데이터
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
  lib/quote/           # 원가표 데이터 · 원가표 매칭 · 원가/단가 계산 · PDF 견적서
  lib/prisma.ts        # PrismaClient 싱글톤 (서버 전용)
  generated/prisma/    # 생성된 Prisma Client (git 제외)
```

## 참고

- 배포 환경(Vercel)에도 `ANTHROPIC_API_KEY` 환경변수를 등록해야 AI 분석이 동작합니다.

- 현재 페이지는 DB를 사용하지 않습니다 (Vercel에서는 SQLite를 쓸 수 없으므로, DB가 필요해지면 Postgres 등 호스팅 DB로 전환하세요).
- `next.config.ts`에 `cacheComponents`가 켜져 있습니다. 서버 컴포넌트에서 DB를 조회할 때는 `await connection()` + `<Suspense>`로 감싸거나 `"use cache"`를 사용하세요 .
- Postgres로 바꾸려면 `schema.prisma`의 provider, `DATABASE_URL`, `src/lib/prisma.ts`의 어댑터(`@prisma/adapter-pg`)를 교체하면 됩니다.
