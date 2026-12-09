import { Workflow } from "@/components/trademate/Workflow";

// Claude 분석 요청(Server Action)이 수십 초 걸릴 수 있어 함수 실행 시간 여유를 둔다
export const maxDuration = 120;

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-10">
      <header className="mb-6">
        <p className="text-sm font-medium text-blue-600">TradeMate AI</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight">해외 견적 작성</h1>
        <p className="mt-2 text-sm text-zinc-500">
          바이어 문의 분석부터 원가 계산, 단가 · 마진 산출, 영문 견적서 PDF 생성까지 한 화면에서 진행합니다.
        </p>
      </header>
      <Workflow />
    </main>
  );
}
