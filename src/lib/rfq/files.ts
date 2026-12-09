import type { Cell, Grid } from "@/lib/quote/import";
import { MAX_PDF_BYTES, MAX_PDF_FILES } from "./limits";

/** 화면에서 들고 있는 첨부 PDF (분석할 때 Claude에 그대로 보낸다) */
export type InquiryPdf = { name: string; size: number; data: string };

export const INQUIRY_FILE_ACCEPT = ".pdf,.xlsx,.csv,.tsv,.txt,.eml";
const MAX_TEXT_CHARS = 15000;

const cellText = (c: Cell): string => {
  if (c === null || c === undefined) return "";
  if (c instanceof Date) return c.toISOString().slice(0, 10);
  return String(c).trim();
};

/** 표를 탭으로 구분한 텍스트로 (빈 행·끝쪽 빈 칸 제거) */
export function gridToText(grid: Grid): string {
  return grid
    .map((row) => {
      const cells = row.map(cellText);
      while (cells.length && !cells[cells.length - 1]) cells.pop();
      return cells.join("\t");
    })
    .filter((line) => line.trim())
    .join("\n");
}

function toBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).replace(/^data:[^,]*,/, ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export type FileReadResult =
  | { kind: "pdf"; pdf: InquiryPdf }
  | { kind: "text"; text: string; truncated: boolean }
  | { kind: "error"; message: string };

/**
 * 문의 첨부 파일 읽기 (기능 1 파일 업로드).
 * - PDF: AI가 직접 읽도록 그대로 첨부
 * - Excel/CSV/텍스트/이메일 파일: 내용을 텍스트로 바꿔 문의 입력란에 붙인다 (사용자가 보고 고칠 수 있게)
 */
export async function readInquiryFile(file: File, existingPdfs: InquiryPdf[]): Promise<FileReadResult> {
  const name = file.name;
  const ext = name.toLowerCase().split(".").pop() ?? "";

  if (ext === "pdf") {
    if (existingPdfs.length >= MAX_PDF_FILES) {
      return { kind: "error", message: `PDF는 최대 ${MAX_PDF_FILES}개까지 첨부할 수 있습니다.` };
    }
    const used = existingPdfs.reduce((sum, p) => sum + p.size, 0);
    if (used + file.size > MAX_PDF_BYTES) {
      return { kind: "error", message: `첨부 PDF는 합계 ${MAX_PDF_BYTES / 1024 / 1024}MB까지 올릴 수 있습니다.` };
    }
    return { kind: "pdf", pdf: { name, size: file.size, data: await toBase64(file) } };
  }

  let text: string;
  if (ext === "xlsx") {
    const { default: readXlsxFile } = await import("read-excel-file/browser");
    const sheets = await readXlsxFile(file);
    text = sheets
      .map((s) => ({ sheet: s.sheet, body: gridToText(s.data as Grid) }))
      .filter((s) => s.body)
      .map((s) => (sheets.length > 1 ? `[${s.sheet}]\n${s.body}` : s.body))
      .join("\n\n");
  } else if (["csv", "tsv", "txt", "eml"].includes(ext)) {
    text = await file.text();
  } else if (ext === "xls") {
    return { kind: "error", message: "예전 Excel 형식(.xls)은 읽을 수 없습니다. .xlsx로 저장한 뒤 올려 주세요." };
  } else {
    return { kind: "error", message: "PDF, Excel(.xlsx), CSV, 텍스트(.txt), 이메일(.eml) 파일만 올릴 수 있습니다." };
  }

  text = text.trim();
  if (!text) return { kind: "error", message: `'${name}'에서 읽을 내용이 없습니다.` };
  const truncated = text.length > MAX_TEXT_CHARS;
  return { kind: "text", text: `[첨부 파일: ${name}]\n${truncated ? text.slice(0, MAX_TEXT_CHARS) : text}`, truncated };
}
