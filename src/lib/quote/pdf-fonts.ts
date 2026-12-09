import { Font } from "@react-pdf/renderer";

/** 한글을 표시하는 PDF 글꼴 (나눔고딕, SIL OFL — public/fonts/OFL.txt) */
export const KOREAN_FONT = "NanumGothic";

let registered = false;

/**
 * PDF 글꼴 등록. baseUrl은 브라우저에서는 사이트 주소(origin), 테스트(Node)에서는 public 폴더 경로.
 */
export function setupPdfFonts(baseUrl: string) {
  if (registered) return;
  Font.register({
    family: KOREAN_FONT,
    fonts: [
      { src: `${baseUrl}/fonts/NanumGothic-Regular.ttf` },
      { src: `${baseUrl}/fonts/NanumGothic-Bold.ttf`, fontWeight: "bold" },
    ],
  });
  // 단어 중간에서 끊으면 하이픈(-)이 붙으므로 띄어쓰기 단위로만 줄바꿈한다
  Font.registerHyphenationCallback((word) => [word]);
  registered = true;
}

/** 브라우저에서 PDF Blob을 파일로 저장 */
export function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
