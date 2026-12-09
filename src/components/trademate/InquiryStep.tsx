"use client";

import { useRef, useState, useTransition } from "react";
import { analyzeInquiry } from "@/app/actions";
import type { RfqAnalysis } from "@/lib/rfq/schema";
import { INQUIRY_FILE_ACCEPT, readInquiryFile, type InquiryPdf } from "@/lib/rfq/files";
import { SAMPLE_INQUIRIES } from "@/lib/rfq/samples";
import { Badge, Button, Card, ErrorMessage, Notice } from "@/components/ui";

const kb = (n: number) => (n < 1024 * 1024 ? `${Math.round(n / 1024)}KB` : `${(n / 1024 / 1024).toFixed(1)}MB`);

export function InquiryStep({
  inquiry,
  pdfs,
  onInquiryChange,
  onPdfsChange,
  onAnalyzed,
}: {
  inquiry: string;
  pdfs: InquiryPdf[];
  onInquiryChange: (v: string) => void;
  onPdfsChange: (pdfs: InquiryPdf[]) => void;
  onAnalyzed: (spec: RfqAnalysis, demo: boolean) => void;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [fileNotice, setFileNotice] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  function submit() {
    setError(null);
    startTransition(async () => {
      const result = await analyzeInquiry(
        inquiry,
        pdfs.map((p) => ({ name: p.name, data: p.data })),
      );
      if (result.ok) onAnalyzed(result.data, result.demo);
      else setError(result.message);
    });
  }

  async function addFiles(files: FileList | File[]) {
    setError(null);
    setFileNotice(null);
    let nextPdfs = pdfs;
    let text = inquiry;
    const notes: string[] = [];
    for (const file of Array.from(files)) {
      try {
        const res = await readInquiryFile(file, nextPdfs);
        if (res.kind === "pdf") {
          nextPdfs = [...nextPdfs, res.pdf];
          notes.push(`'${file.name}'을(를) 첨부했습니다. 분석할 때 AI가 PDF를 직접 읽습니다.`);
        } else if (res.kind === "text") {
          text = text.trim() ? `${text.trim()}\n\n${res.text}` : res.text;
          notes.push(
            `'${file.name}' 내용을 입력란에 붙였습니다${res.truncated ? " (너무 길어 앞부분만)" : ""}. 확인 후 분석하세요.`,
          );
        } else {
          notes.push(`⚠ ${res.message}`);
        }
      } catch (e) {
        console.error(e);
        notes.push(`⚠ '${file.name}'을(를) 읽지 못했습니다.`);
      }
    }
    if (nextPdfs !== pdfs) onPdfsChange(nextPdfs);
    if (text !== inquiry) onInquiryChange(text);
    setFileNotice(notes.join("\n"));
  }

  return (
    <Card
      title="1. 바이어 문의 입력"
      description="이메일 본문이나 RFQ 내용을 붙여넣거나, 바이어가 보낸 파일(PDF · Excel · CSV · 텍스트 · 이메일)을 올리세요."
    >
      <div className="mb-2 flex flex-wrap gap-1">
        {SAMPLE_INQUIRIES.map((sample) => (
          <Button key={sample.label} size="sm" variant="ghost" onClick={() => onInquiryChange(sample.text)}>
            {sample.label}
          </Button>
        ))}
      </div>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (e.dataTransfer.files.length) void addFiles(e.dataTransfer.files);
        }}
        className={`rounded-lg ${dragging ? "ring-2 ring-blue-500" : ""}`}
      >
        <textarea
          aria-label="바이어 문의 내용"
          value={inquiry}
          onChange={(e) => onInquiryChange(e.target.value)}
          placeholder={"Dear Sales Team,\n\nWe are interested in purchasing ...\n\n(파일을 여기로 끌어다 놓아도 됩니다)"}
          rows={16}
          disabled={pending}
          className="w-full resize-y rounded-lg border border-zinc-300 bg-white p-3 font-mono text-sm leading-relaxed outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-zinc-700 dark:bg-zinc-950"
        />
      </div>

      {/* 기능 1. 파일 업로드 */}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <input
          ref={fileInput}
          type="file"
          multiple
          accept={INQUIRY_FILE_ACCEPT}
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) void addFiles(e.target.files);
            e.target.value = "";
          }}
        />
        <Button size="sm" onClick={() => fileInput.current?.click()} disabled={pending}>
          파일 올리기
        </Button>
        <span className="text-xs text-zinc-500">PDF는 AI가 직접 읽고, Excel · CSV · 텍스트는 입력란에 내용을 붙입니다.</span>
      </div>
      {pdfs.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-2">
          {pdfs.map((p, i) => (
            <li key={`${p.name}-${i}`} className="flex items-center gap-1">
              <Badge tone="info">
                📎 {p.name} · {kb(p.size)}
              </Badge>
              <Button
                size="sm"
                variant="danger"
                aria-label={`${p.name} 첨부 삭제`}
                disabled={pending}
                onClick={() => onPdfsChange(pdfs.filter((_, j) => j !== i))}
              >
                ×
              </Button>
            </li>
          ))}
        </ul>
      )}
      {fileNotice && (
        <div className="mt-2 whitespace-pre-line">
          <Notice>{fileNotice}</Notice>
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button variant="primary" onClick={submit} disabled={pending || (!inquiry.trim() && pdfs.length === 0)}>
          {pending ? "AI가 분석 중입니다…" : "AI 분석하기"}
        </Button>
        {pending && (
          <span className="text-sm text-zinc-500">
            제품 사양 추출 · 누락 정보 확인 중 (보통 10~30초{pdfs.length ? ", PDF가 있으면 더 걸릴 수 있음" : ""})
          </span>
        )}
      </div>
      {error && (
        <div className="mt-3">
          <ErrorMessage>{error}</ErrorMessage>
        </div>
      )}
    </Card>
  );
}
