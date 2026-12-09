"use client";

import { useState } from "react";
import { addCountry, editCountry, removeCountry } from "@/app/quotes/actions";
import { flagOf, suggestCountry, UNASSIGNED, type QuoteCountry } from "@/lib/quote/countries";
import { Button, ErrorMessage, inputClass, Modal } from "@/components/ui";

/** 전체 견적을 뜻하는 폴더 id */
export const ALL = "__all";

function FolderIcon({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 24 24" className={`h-6 w-6 shrink-0 ${className}`} aria-hidden>
      <path d="M3 6.5A2.5 2.5 0 0 1 5.5 4h3.8l2 2.2h7.2A2.5 2.5 0 0 1 21 8.7v8.8a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5Z" fill="currentColor" />
      <path d="M3 9h18" stroke="white" strokeOpacity={0.35} strokeWidth={1.2} />
    </svg>
  );
}

function FolderButton({
  active,
  onClick,
  icon,
  label,
  count,
  muted = false,
}: {
  active: boolean;
  onClick: () => void;
  icon: string;
  label: React.ReactNode;
  count: number;
  muted?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`flex min-w-0 items-center gap-2.5 rounded-lg border px-3 py-2.5 text-left transition-colors ${
        active ? "border-blue-600 bg-blue-50 ring-1 ring-blue-600" : "border-slate-200 bg-white hover:border-blue-300 hover:bg-slate-50"
      }`}
    >
      <FolderIcon className={icon} />
      <span className="min-w-0 flex-1">
        <span className={`block truncate text-sm font-medium ${muted ? "text-slate-500" : "text-slate-900"}`}>{label}</span>
        <span className="block text-xs text-slate-500 tabular-nums">견적 {count}건</span>
      </span>
    </button>
  );
}

/** 나라별 폴더 목록: 전체 · 나라 폴더들 · 미분류 · + 나라 추가 */
export function CountryFolders({
  countries,
  counts,
  selected,
  onSelect,
  onChanged,
}: {
  countries: QuoteCountry[];
  /** 폴더 id → 견적 수 (ALL, UNASSIGNED 포함) */
  counts: Record<string, number>;
  selected: string;
  onSelect: (id: string) => void;
  /** 폴더를 추가 · 수정 · 삭제한 뒤 (추가 · 수정이면 그 폴더) */
  onChanged: (folder: QuoteCountry | null) => void;
}) {
  const [editing, setEditing] = useState<QuoteCountry | "new" | null>(null);
  const current = countries.find((c) => c.id === selected);

  return (
    <div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
        <FolderButton active={selected === ALL} onClick={() => onSelect(ALL)} icon="text-blue-700" label="전체" count={counts[ALL] ?? 0} />
        {countries.map((c) => (
          <FolderButton
            key={c.id}
            active={selected === c.id}
            onClick={() => onSelect(c.id)}
            icon="text-amber-400"
            label={
              <>
                {flagOf(c.code) && <span className="mr-1">{flagOf(c.code)}</span>}
                {c.name}
              </>
            }
            count={counts[c.id] ?? 0}
          />
        ))}
        <FolderButton
          active={selected === UNASSIGNED}
          onClick={() => onSelect(UNASSIGNED)}
          icon="text-slate-300"
          label="미분류"
          count={counts[UNASSIGNED] ?? 0}
          muted
        />
        <button
          type="button"
          onClick={() => setEditing("new")}
          className="flex items-center justify-center gap-2 rounded-lg border-2 border-dashed border-slate-300 px-3 py-2.5 text-sm font-medium text-slate-500 transition-colors hover:border-blue-400 hover:bg-blue-50 hover:text-blue-700"
        >
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-blue-600 text-base leading-none text-white" aria-hidden>
            +
          </span>
          나라 추가
        </button>
      </div>

      {current && (
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
          <span>
            자동 분류 이름: <span className="text-slate-800">{[current.name, current.code, ...current.aliases].filter(Boolean).join(", ")}</span>
          </span>
          <span className="ml-auto flex gap-1.5">
            <Button size="sm" onClick={() => setEditing(current)}>
              이름 · 별칭 수정
            </Button>
            <Button
              size="sm"
              variant="danger"
              onClick={async () => {
                if (!confirm(`'${current.name}' 폴더를 삭제할까요?\n폴더 안의 견적은 삭제되지 않고 바이어 국가에 따라 다시 분류됩니다.`)) return;
                const res = await removeCountry(current.id);
                if (!res.ok) return alert(res.message);
                onChanged(null);
              }}
            >
              폴더 삭제
            </Button>
          </span>
        </div>
      )}
      {selected === UNASSIGNED && (
        <p className="mt-3 rounded-lg bg-orange-50 px-3 py-2 text-xs text-orange-800">
          바이어 국가가 비어 있거나 어떤 폴더 이름 · 별칭과도 맞지 않는 견적입니다. 나라를 추가하거나, 견적 상세에서 폴더를 직접 지정하세요.
        </p>
      )}

      {editing && (
        <CountryEditor
          initial={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(c) => {
            setEditing(null);
            onChanged(c);
          }}
        />
      )}
    </div>
  );
}

function CountryEditor({
  initial,
  onClose,
  onSaved,
}: {
  initial: QuoteCountry | null;
  onClose: () => void;
  onSaved: (c: QuoteCountry) => void;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [code, setCode] = useState(initial?.code ?? "");
  const [aliases, setAliases] = useState(initial?.aliases.join(", ") ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  /** 새 폴더: 아는 나라 이름을 입력하면 코드 · 영문 별칭을 채워 준다 (비어 있을 때만, 이후 수정 가능) */
  function changeName(value: string) {
    setName(value);
    const s = initial ? null : suggestCountry(value);
    if (!s) return;
    if (!code) setCode(s.code);
    if (!aliases.trim()) setAliases(s.aliases.join(", "));
  }

  async function save() {
    setBusy(true);
    const input = {
      name: name.trim(),
      code: code.trim(),
      aliases: aliases
        .split(/[,\n]/)
        .map((a) => a.trim())
        .filter(Boolean),
    };
    const res = initial ? await editCountry(initial.id, input) : await addCountry(input);
    setBusy(false);
    if (!res.ok) return setError(res.message);
    onSaved(res.data);
  }

  return (
    <Modal
      title={initial ? `'${initial.name}' 폴더 수정` : "나라 폴더 추가"}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>취소</Button>
          <Button variant="primary" disabled={busy || !name.trim()} onClick={() => void save()}>
            {busy ? "저장 중…" : initial ? "저장" : "추가"}
          </Button>
        </>
      }
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        {error && <ErrorMessage>{error}</ErrorMessage>}
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-slate-700">나라 이름</span>
          <input autoFocus value={name} onChange={(e) => changeName(e.target.value)} placeholder="예: 베트남" className={inputClass} />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-slate-700">국가 코드 (선택, 국기 표시)</span>
          <span className="flex items-center gap-2">
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase().slice(0, 2))}
              placeholder="VN"
              className={`${inputClass} w-20!`}
            />
            <span className="text-lg">{flagOf(code)}</span>
          </span>
        </label>
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-slate-700">자동 분류에 쓸 다른 이름 (쉼표로 구분)</span>
          <textarea
            value={aliases}
            onChange={(e) => setAliases(e.target.value)}
            rows={2}
            placeholder="Vietnam, Viet Nam, VNM"
            className={inputClass}
          />
          <span className="mt-1 block text-xs text-slate-500">
            견적서의 바이어 국가(Buyer Country)가 나라 이름 · 코드 · 이 이름들 중 하나와 같으면 이 폴더로 자동 분류됩니다. 대소문자 · 띄어쓰기는 구분하지 않습니다.
          </span>
        </label>
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}
