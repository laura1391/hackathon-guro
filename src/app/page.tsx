import { InquiryAnalyzer } from "@/components/inquiry/InquiryAnalyzer";

// Claude 분석 요청(Server Action)이 수십 초 걸릴 수 있어 함수 실행 시간 여유를 둔다
export const maxDuration = 120;

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-10">
      <header className="mb-8">
        <p className="text-sm font-medium text-blue-600">TradeMate AI</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight">바이어 문의 분석</h1>
        <p className="mt-2 text-sm text-zinc-500">
          해외 바이어의 이메일이나 RFQ를 붙여넣으면 제품 사양을 추출하고, 견적에 필요한 정보가
          빠졌는지 확인한 뒤 영문 회신 이메일을 만들어 드립니다.
        </p>
      </header>
      <InquiryAnalyzer />
    </main>
  );
}
