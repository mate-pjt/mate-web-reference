"use client";

import { useCallback, useEffect, useState } from "react";

import type { CompanyBasicProfileResponse } from "@/data/company-profile/api-types";
import {
  getCompanyBasicProfile,
  updateCompanyContactInformation,
} from "@/data/company-profile/client";
import { openingDateLabel } from "@/data/company-profile/basic-information";
import { companyPrimaryIndustries } from "@/data/company-profile/primary-industries";
import { useCompanyTeamSession } from "@/features/team-preview/company-team-access";

export function CompanyBasicProfile() {
  const { accessToken, companyId, hasPermission } = useCompanyTeamSession();
  const canEdit = hasPermission("COMPANY_INFORMATION_EDIT");
  const [profile, setProfile] = useState<CompanyBasicProfileResponse | null>(null);
  const [telephoneNumber, setTelephoneNumber] = useState("");
  const [status, setStatus] = useState<"loading" | "ready" | "saving" | "error">("loading");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    try {
      const next = await getCompanyBasicProfile(accessToken, companyId);
      setProfile(next);
      setTelephoneNumber(next.telephoneNumber ?? "");
      setStatus("ready");
      setMessage("");
    } catch {
      setStatus("error");
      setMessage("회사 정보를 불러오지 못했어요.");
    }
  }, [accessToken, companyId]);

  useEffect(() => {
    void Promise.resolve().then(() => {
      setStatus("loading");
      setMessage("");
      return load();
    });
  }, [load]);

  function reload() {
    setStatus("loading");
    setMessage("");
    void load();
  }

  async function save(nextTelephoneNumber: string | null) {
    setStatus("saving");
    setMessage("");
    try {
      const updated = await updateCompanyContactInformation(accessToken, companyId, nextTelephoneNumber);
      setProfile((current) => current ? { ...current, ...updated } : current);
      setTelephoneNumber(updated.telephoneNumber ?? "");
      setStatus("ready");
      setMessage(updated.telephoneNumber === null ? "전화번호를 비웠어요." : "전화번호를 저장했어요.");
    } catch {
      setStatus("error");
      setMessage("전화번호를 저장하지 못했어요.");
    }
  }

  if (status === "loading") {
    return <StateMessage label="회사 정보를 불러오고 있어요." loading />;
  }
  if (!profile) {
    return <StateMessage label={message || "회사 정보가 없어요."} onRetry={status === "error" ? reload : undefined} />;
  }

  const address = profile.address
    ? [profile.address.zipCode, profile.address.baseAddress, profile.address.detailAddress].filter(Boolean).join(" ")
    : "미제공";
  const primaryIndustries = companyPrimaryIndustries(profile);

  return (
    <div className="w-full">
      <div className="mb-8">
        <p className="type-caption-1 text-primary-400">나의 메이트</p>
        <h1 className="mt-3 type-heading-5 text-grayscale-900">회사 정보</h1>
        <p className="mt-3 type-body-8 text-grayscale-500">확정된 회사 정보와 현재 주 업종을 확인하고 운영 전화번호를 관리합니다.</p>
      </div>

      <section className="rounded-2xl border border-grayscale-100 bg-white p-8">
        <div className="grid gap-x-12 gap-y-6 md:grid-cols-2">
          <Information label="회사명" value={profile.companyName} />
          <Information label="사업자등록번호" value={profile.businessNumber} />
          <Information label="대표자명" value={profile.representativeName ?? "미제공"} />
          <Information label="인증 상태" value={profile.verificationStatus} />
          <Information label="주소" value={address} />
          <Information label="개업일" value={openingDateLabel(profile.openingDate)} />
          <PrimaryIndustries industries={primaryIndustries} />
        </div>

        <div className="mt-8 border-t border-grayscale-100 pt-8">
          <label className="type-body-7 text-grayscale-700" htmlFor="company-telephone">운영 전화번호</label>
          {canEdit ? <div className="mt-3 flex gap-3">
            <input
              className="h-12 min-w-0 flex-1 rounded-lg border border-grayscale-200 px-4 type-body-7 outline-none focus:border-primary-400"
              id="company-telephone"
              maxLength={30}
              onChange={(event) => setTelephoneNumber(event.target.value)}
              placeholder="전화번호를 입력해 주세요"
              value={telephoneNumber}
            />
            <button
              className="rounded-lg bg-primary-400 px-6 type-body-7 text-white disabled:opacity-50"
              disabled={status === "saving"}
              onClick={() => void save(telephoneNumber)}
              type="button"
            >저장</button>
            <button
              className="rounded-lg bg-grayscale-100 px-6 type-body-7 text-grayscale-700 disabled:opacity-50"
              disabled={status === "saving"}
              onClick={() => void save(null)}
              type="button"
            >비우기</button>
          </div> : <p className="mt-3 type-body-6 text-grayscale-800">{profile.telephoneNumber ?? "미제공"}</p>}
          {message ? <p className={`mt-3 type-body-8 ${status === "error" ? "text-red-500" : "text-primary-500"}`}>{message}</p> : null}
        </div>
      </section>
    </div>
  );
}

function Information({ label, value }: { readonly label: string; readonly value: string }) {
  return <div><p className="type-caption-1 text-grayscale-400">{label}</p><p className="mt-2 type-body-6 text-grayscale-800">{value}</p></div>;
}

function PrimaryIndustries({ industries }: { readonly industries: readonly { readonly code: string; readonly name: string }[] }) {
  return <div><p className="type-caption-1 text-grayscale-400">주력업종</p>{industries.length > 0 ? <div className="mt-2 flex flex-wrap gap-2">{industries.map((industry) => <span className="rounded-lg bg-grayscale-50 px-3 py-1.5 type-body-8 text-grayscale-800" key={industry.code}>{industry.name} ({industry.code})</span>)}</div> : <p className="mt-2 type-body-6 text-grayscale-800">미제공</p>}</div>;
}

function StateMessage({ label, loading = false, onRetry }: { readonly label: string; readonly loading?: boolean; readonly onRetry?: () => void }) {
  return <div className="rounded-xl bg-grayscale-50 px-6 py-12 text-center">{loading ? <span aria-hidden className="mx-auto mb-4 block size-8 animate-spin rounded-full border-4 border-primary-200 border-t-primary-400" /> : null}<p className="type-body-8 text-grayscale-600">{label}</p>{onRetry ? <button className="mt-5 rounded-lg bg-primary-400 px-5 py-2 type-body-7 text-white" onClick={onRetry} type="button">다시 불러오기</button> : null}</div>;
}
