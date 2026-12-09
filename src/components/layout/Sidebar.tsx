"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";

/** 좌측 사이드바 (spec 9). 모바일에서는 상단 바 + 펼치는 메뉴 */

const icon = (path: ReactNode) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5 shrink-0" aria-hidden>
    {path}
  </svg>
);

const NAV = [
  {
    href: "/",
    label: "대시보드",
    icon: icon(
      <>
        <rect x="3" y="3" width="7" height="9" rx="1.5" />
        <rect x="14" y="3" width="7" height="5" rx="1.5" />
        <rect x="14" y="12" width="7" height="9" rx="1.5" />
        <rect x="3" y="16" width="7" height="5" rx="1.5" />
      </>,
    ),
  },
  {
    href: "/quotes/new",
    label: "신규 견적 작성",
    icon: icon(
      <>
        <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
        <path d="M14 3v5h5M12 11v6M9 14h6" />
      </>,
    ),
  },
  {
    href: "/quotes",
    label: "견적 이력",
    icon: icon(
      <>
        <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
        <path d="M3 3v5h5M12 7v5l3 2" />
      </>,
    ),
  },
  {
    href: "/cost-tables",
    label: "제품별 원가표",
    icon: icon(
      <>
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <path d="M3 10h18M9 10v10M15 10v10" />
      </>,
    ),
  },
] as const;

function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  if (href === "/quotes") return pathname === "/quotes";
  return pathname === href || pathname.startsWith(`${href}/`);
}

function Brand() {
  return (
    <Link href="/" className="no-hover-lift flex items-center gap-2.5">
      <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-sky-400 to-blue-600 text-white shadow-lg shadow-sky-500/20">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} className="h-5 w-5" aria-hidden>
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12h18M12 3c2.8 3 2.8 15 0 18M12 3c-2.8 3-2.8 15 0 18" />
        </svg>
      </span>
      <span className="leading-tight">
        <span className="block text-sm font-bold tracking-tight text-white">TradeMate AI</span>
        <span className="block whitespace-nowrap text-[9.5px] font-medium tracking-[0.02em] text-slate-400">AI EXPORT QUOTATION MANAGEMENT</span>
      </span>
    </Link>
  );
}

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <ul className="space-y-1">
      {NAV.map((item) => {
        const active = isActive(pathname, item.href);
        return (
          <li key={item.href}>
            <Link
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                active ? "bg-white text-blue-800 shadow-sm" : "text-slate-300 hover:bg-white/10 hover:text-white"
              }`}
            >
              {item.icon}
              {item.label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function Sidebar() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  // 다른 페이지로 이동하면 모바일 메뉴 닫기
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 경로 변경에 맞춰 메뉴 닫기
    setOpen(false);
  }, [pathname]);

  return (
    <>
      {/* 데스크톱 사이드바 */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-white/10 bg-[#0a1530]/80 px-4 py-6 backdrop-blur-xl lg:flex">
        <div className="px-2">
          <Brand />
        </div>
        <nav aria-label="주 메뉴" className="mt-8 flex-1">
          <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500">Menu</p>
          <NavLinks />
        </nav>
        <div className="rounded-lg border border-white/10 bg-white/5 p-3 text-xs text-slate-400">
          <p className="font-medium text-slate-200">AI 견적 도우미</p>
          <p className="mt-1 leading-relaxed">문의 분석 → 원가 계산 → 영문 견적서 PDF까지 한 번에 진행합니다.</p>
        </div>
      </aside>

      {/* 모바일 상단 바 */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-white/10 bg-[#0a1530]/85 px-4 py-3 backdrop-blur-xl lg:hidden">
        <Brand />
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-controls="mobile-menu"
          aria-label={open ? "메뉴 닫기" : "메뉴 열기"}
          className="rounded-md p-2 text-slate-200 hover:bg-white/10"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="h-6 w-6" aria-hidden>
            {open ? <path d="M6 6l12 12M18 6 6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
          </svg>
        </button>
      </header>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" id="mobile-menu">
          <button type="button" aria-label="메뉴 닫기" className="absolute inset-0 bg-black/50" onClick={() => setOpen(false)} />
          <nav aria-label="주 메뉴" className="absolute inset-y-0 left-0 w-72 bg-[#0a1530] px-4 py-6 shadow-2xl">
            <div className="mb-8 px-2">
              <Brand />
            </div>
            <NavLinks onNavigate={() => setOpen(false)} />
          </nav>
        </div>
      )}
    </>
  );
}
