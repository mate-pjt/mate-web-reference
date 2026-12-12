import type {
  CompanyBasicInformationUpdateRequest,
  CompanyBasicProfileResponse,
  CompanyPrimaryIndustry,
} from "./api-types";
import { companyPrimaryIndustries } from "./primary-industries.ts";

/**
 * 마이페이지 "정보 직접 편집"에서 PUT /basic-information으로 저장하는 항목의 입력 상태다.
 * 개업일은 서버가 날짜 전체(yyyy-MM-dd)를 받으므로 연·월·일을 따로 고르게 하고 빈 값을 지어내지 않는다.
 */
export type BasicInformationDraft = {
  /** 개업일 규칙을 정하는 회사 인증 상태. VERIFIED는 개업일 필수, UNVERIFIED는 서버가 기존 개업일을 보존하므로 편집하지 않는다. */
  readonly verificationStatus: string;
  readonly industries: readonly CompanyPrimaryIndustry[];
  readonly primaryIndustryCode: string;
  readonly zipCode: string;
  readonly baseAddress: string;
  readonly detailAddress: string;
  readonly openingYear: string;
  readonly openingMonth: string;
  readonly openingDay: string;
};

export type BasicInformationRequestResult =
  | { readonly ok: true; readonly request: CompanyBasicInformationUpdateRequest }
  | { readonly ok: false; readonly message: string };

/** 서버 응답의 현재 값으로 편집 상태를 만든다. 대표 업종은 응답의 primaryIndustry를 따른다. */
export function basicInformationDraft(profile: CompanyBasicProfileResponse): BasicInformationDraft {
  const industries = companyPrimaryIndustries(profile);
  const [openingYear = "", openingMonth = "", openingDay = ""] = profile.openingDate
    ? profile.openingDate.split("-").map((part) => String(Number(part)))
    : [];
  return {
    verificationStatus: profile.verificationStatus,
    industries,
    primaryIndustryCode: profile.primaryIndustry?.code ?? industries[0]?.code ?? "",
    zipCode: profile.address?.zipCode ?? "",
    baseAddress: profile.address?.baseAddress ?? "",
    detailAddress: profile.address?.detailAddress ?? "",
    openingYear,
    openingMonth,
    openingDay,
  };
}

/** 업종을 목록에 더한다. 이미 있으면 그대로 두고, 첫 업종이면 대표로 정한다. */
export function addIndustry(draft: BasicInformationDraft, industry: CompanyPrimaryIndustry): BasicInformationDraft {
  if (draft.industries.some((item) => item.code === industry.code)) return draft;
  return {
    ...draft,
    industries: [...draft.industries, { code: industry.code, name: industry.name }],
    primaryIndustryCode: draft.primaryIndustryCode || industry.code,
  };
}

/** 업종을 목록에서 뺀다. 대표 업종을 빼면 남은 첫 업종을 대표로 정해 대표가 없는 상태를 만들지 않는다. */
export function removeIndustry(draft: BasicInformationDraft, code: string): BasicInformationDraft {
  const industries = draft.industries.filter((item) => item.code !== code);
  const primaryIndustryCode = draft.primaryIndustryCode === code ? industries[0]?.code ?? "" : draft.primaryIndustryCode;
  return { ...draft, industries, primaryIndustryCode };
}

/** 해당 연·월의 마지막 날짜다. 연이나 월을 고르지 않았으면 31일까지 보여 준다. */
export function daysInMonth(year: string, month: string): number {
  if (!year || !month) return 31;
  return new Date(Date.UTC(Number(year), Number(month), 0)).getUTCDate();
}

/** 편집 상태를 서버 요청으로 바꾼다. 서버 규칙 중 화면에서 바로 알 수 있는 것만 먼저 확인한다. */
export function basicInformationRequest(draft: BasicInformationDraft): BasicInformationRequestResult {
  if (draft.industries.length === 0) return { ok: false, message: "주력업종을 1개 이상 선택해 주세요." };
  if (!draft.industries.some((item) => item.code === draft.primaryIndustryCode)) {
    return { ok: false, message: "대표 업종을 선택해 주세요." };
  }

  const zipCode = draft.zipCode.trim();
  const baseAddress = draft.baseAddress.trim();
  const detailAddress = draft.detailAddress.trim();
  if (!baseAddress && (zipCode || detailAddress)) return { ok: false, message: "기본 주소를 입력해 주세요." };

  const parts = draft.verificationStatus === "UNVERIFIED" ? ["", "", ""] : [draft.openingYear, draft.openingMonth, draft.openingDay];
  if (draft.verificationStatus === "VERIFIED" && !parts.every(Boolean)) {
    return { ok: false, message: "인증된 회사는 개업일을 비울 수 없어요. 연·월·일을 모두 골라 주세요." };
  }
  if (parts.some(Boolean) && !parts.every(Boolean)) {
    return { ok: false, message: "개업일은 연·월·일을 모두 고르거나 모두 비워 주세요." };
  }
  if (parts.every(Boolean) && Number(parts[2]) > daysInMonth(parts[0], parts[1])) {
    return { ok: false, message: "없는 날짜예요. 개업일을 다시 골라 주세요." };
  }

  return {
    ok: true,
    request: {
      industryCodes: draft.industries.map((item) => item.code),
      primaryIndustryCode: draft.primaryIndustryCode,
      address: baseAddress ? { zipCode: zipCode || null, baseAddress, detailAddress: detailAddress || null } : null,
      openingDate: parts.every(Boolean) ? `${parts[0]}-${parts[1].padStart(2, "0")}-${parts[2].padStart(2, "0")}` : null,
    },
  };
}

/** 서버 값과 비교해 저장할 변경이 있는지 본다. 바뀐 것이 없으면 PUT을 보내지 않는다. */
export function basicInformationChanged(profile: CompanyBasicProfileResponse, draft: BasicInformationDraft): boolean {
  // 검증 전에 입력값끼리 비교한다. 손대지 않은 항목은 서버 값이 비어 있어도 검증·저장하지 않는다.
  const comparable = (value: BasicInformationDraft) => JSON.stringify([
    value.industries.map((item) => item.code), value.primaryIndustryCode,
    value.zipCode.trim(), value.baseAddress.trim(), value.detailAddress.trim(),
    value.openingYear, value.openingMonth, value.openingDay,
  ]);
  return comparable(basicInformationDraft(profile)) !== comparable(draft);
}

/** 서류 등록 제안은 YYYYMMDD, 회사 정보는 YYYY-MM-DD로 받는다. */
export function openingDateLabel(value: string | null | undefined): string {
  const date = value?.trim();
  if (!date) return "-";
  if (/^\d{4}\.(0[1-9]|1[0-2])$/.test(date)) return date;
  const match = date.match(/^(\d{4})(-?)(0[1-9]|1[0-2])\2(\d{2})$/);
  if (!match) return "-";
  const [, year, , month, day] = match;
  if (Number(day) < 1 || Number(day) > daysInMonth(year, month)) return "-";
  return `${year}.${month}`;
}
