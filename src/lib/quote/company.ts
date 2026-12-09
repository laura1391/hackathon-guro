/**
 * 견적서에 들어가는 우리 회사 정보와 로고 (spec 6-2).
 * 한 번 입력하면 이 브라우저에 저장해 다음 견적부터 자동으로 채운다.
 */
export type CompanyProfile = {
  name: string;
  address: string;
  contact: string;
  /** PNG/JPEG data URL */
  logo: string | null;
};

export const DEFAULT_COMPANY: CompanyProfile = {
  name: "Your Company Co., Ltd.",
  address: "Address, Republic of Korea",
  contact: "Tel. +82-00-0000-0000 / sales@yourcompany.com",
  logo: null,
};

const KEY = "trademate.company.v1";
export const MAX_LOGO_BYTES = 300 * 1024;

export function loadCompany(): CompanyProfile {
  if (typeof window === "undefined") return DEFAULT_COMPANY;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return DEFAULT_COMPANY;
    const p = JSON.parse(raw) as Partial<CompanyProfile>;
    return {
      name: typeof p.name === "string" ? p.name : DEFAULT_COMPANY.name,
      address: typeof p.address === "string" ? p.address : DEFAULT_COMPANY.address,
      contact: typeof p.contact === "string" ? p.contact : DEFAULT_COMPANY.contact,
      logo: typeof p.logo === "string" && /^data:image\/(png|jpeg);base64,/.test(p.logo) ? p.logo : null,
    };
  } catch {
    return DEFAULT_COMPANY;
  }
}

export function saveCompany(profile: CompanyProfile): boolean {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(profile));
    return true;
  } catch {
    return false; // 저장 공간 부족 등
  }
}

/** 로고 파일 → data URL (PNG/JPEG, 300KB 이하) */
export function readLogo(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!/^image\/(png|jpeg)$/.test(file.type)) return reject(new Error("PNG 또는 JPG 이미지만 사용할 수 있습니다."));
    if (file.size > MAX_LOGO_BYTES) return reject(new Error("로고는 300KB 이하 이미지로 올려 주세요."));
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("이미지를 읽지 못했습니다."));
    reader.readAsDataURL(file);
  });
}
