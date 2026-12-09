"use client";

import { useActionState, useState } from "react";
import { analyzeInquiry, type AnalyzeState } from "@/app/actions";
import { AnalysisResult } from "./AnalysisResult";
import { SAMPLE_INQUIRIES } from "./samples";

const initialState: AnalyzeState = { status: "idle" };

export function InquiryAnalyzer() {
  const [state, formAction, pending] = useActionState(analyzeInquiry, initialState);
  const [inquiry, setInquiry] = useState("");

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
      <section>
        <form action={formAction} className="flex flex-col gap-3 lg:sticky lg:top-6">
          <div className="flex items-center justify-between">
            <label htmlFor="inquiry" className="text-sm font-semibold">
              1. 바이어 문의 입력
            </label>
            <div className="flex gap-1">
              {SAMPLE_INQUIRIES.map((sample) => (
                <button
                  key={sample.label}
                  type="button"
                  onClick={() => setInquiry(sample.text)}
                  className="rounded border border-zinc-300 px-2 py-0.5 text-xs text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
                >
                  {sample.label}
                </button>
              ))}
            </div>
          </div>
          <textarea
            id="inquiry"
            name="inquiry"
            value={inquiry}
            onChange={(e) => setInquiry(e.target.value)}
            placeholder="바이어 이메일 또는 RFQ 내용을 붙여넣으세요."
            rows={18}
            className="w-full resize-y rounded-lg border border-zinc-300 bg-white p-3 font-mono text-sm leading-relaxed outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-zinc-700 dark:bg-zinc-900"
          />
          <button
            type="submit"
            disabled={pending || !inquiry.trim()}
            className="rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {pending ? "AI가 분석 중입니다…" : "AI 분석하기"}
          </button>
          {state.status === "error" && !pending && (
            <p role="alert" className="rounded-md bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
              {state.message}
            </p>
          )}
        </form>
      </section>

      <section aria-live="polite">
        {pending ? (
          <LoadingPanel />
        ) : state.status === "success" ? (
          <AnalysisResult result={state.result} />
        ) : (
          <EmptyPanel />
        )}
      </section>
    </div>
  );
}

function EmptyPanel() {
  return (
    <div className="flex h-full min-h-64 items-center justify-center rounded-lg border border-dashed border-zinc-300 p-8 text-center text-sm text-zinc-500 dark:border-zinc-700">
      왼쪽에 문의 내용을 입력하고 &lsquo;AI 분석하기&rsquo;를 누르면
      <br />
      분석 결과가 여기에 표시됩니다.
    </div>
  );
}

function LoadingPanel() {
  return (
    <div className="space-y-4" aria-busy="true">
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-32 animate-pulse rounded-lg bg-zinc-100 dark:bg-zinc-800" />
      ))}
      <p className="text-center text-sm text-zinc-500">
        제품 사양 추출 · 누락 정보 확인 · 회신 이메일 작성 중 (보통 10~30초)
      </p>
    </div>
  );
}
