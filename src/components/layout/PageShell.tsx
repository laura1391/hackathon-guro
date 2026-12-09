import type { ReactNode } from "react";

/**
 * 페이지 공통 틀: 우주 배경 위 상단 페이지 제목 + 밝은 작업 패널 (spec 9).
 * 작업 패널에는 backdrop-filter를 쓰지 않는다 — 안쪽 모달(position: fixed)의 기준이 패널로 바뀌기 때문.
 */
export function PageShell({
  eyebrow,
  title,
  description,
  actions,
  children,
  width = "wide",
}: {
  eyebrow?: string;
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  width?: "wide" | "normal";
}) {
  return (
    <main className={`mx-auto w-full min-w-0 flex-1 px-4 pb-12 pt-6 sm:px-8 sm:pt-10 ${width === "wide" ? "max-w-7xl" : "max-w-6xl"}`}>
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          {eyebrow && <p className="text-xs font-semibold uppercase tracking-[0.18em] text-sky-300/90">{eyebrow}</p>}
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-white sm:text-3xl">{title}</h1>
          {description && <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-300">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </header>
      <div className="work-panel min-w-0 rounded-2xl p-3 sm:p-6">{children}</div>
    </main>
  );
}
