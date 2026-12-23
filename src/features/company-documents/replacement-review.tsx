"use client";

import { useEffect, useState } from "react";
import Image from "@/components/ui/figma-image";
import { ReferenceDialog } from "@/components/ui/reference-dialog";
import type { CompanyDocumentProcessingResponse } from "@/data/company-documents/api-types";
import { getCompanyDocument } from "@/data/company-documents/client";
import type { CompanyBasicProfileResponse } from "@/data/company-profile/api-types";
import { getCompanyBasicProfile } from "@/data/company-profile/client";
import { inactiveBusinessMessage, isInactiveBusiness } from "@/data/company-onboarding/status";
import { CompanyInformationConfirmation } from "@/features/company-onboarding/company-information-confirmation";
import { BackButton, OnboardingButton } from "@/features/reference-preview/figma-onboarding-ui";
import { useCompanyTeamSession } from "@/features/team-preview/company-team-access";

type Review =
  | { state: "waiting" }
  | { state: "verified"; fields: NonNullable<CompanyDocumentProcessingResponse["extractedFields"]> }
  | { state: "unavailable" | "changed" | "reupload" | "inactive" | "retry" };

const pending = ["OCR_PENDING", "OCR_PROCESSING", "OCR_RETRY_WAIT", "OCR_SUCCEEDED", "VERIFICATION_PENDING"];

function result(document: CompanyDocumentProcessingResponse, documentId: string, versionId: string): Review {
  if (document.documentId !== documentId || document.versionId !== versionId) return { state: "changed" };
  if (pending.includes(document.status)) return { state: "waiting" };
  if (document.status === "VERIFIED" && document.current) {
    return document.extractedFields ? { state: "verified", fields: document.extractedFields } : { state: "unavailable" };
  }
  if (document.canRetry) return { state: "retry" };
  if (isInactiveBusiness(document)) return { state: "inactive" };
  if (["REUPLOAD_REQUIRED", "OCR_FAILED", "VERIFICATION_REJECTED", "VERIFICATION_FAILED"].includes(document.status)) return { state: "reupload" };
  return { state: "changed" };
}

const notices = {
  unavailable: ["처리 상태를 다시 확인해 주세요", "서류를 다시 올리지 않아도 돼요. 잠시 후 상태를 확인해 주세요."],
  changed: ["서류 상태가 변경되었어요", "최신 서류와 버전기록을 확인해 주세요."],
  reupload: ["서류 정보를 불러오지 못했어요", "정확한 사업자등록증명서 파일을 다시 첨부해 주세요."],
  inactive: ["휴업하거나 폐업한 사업자예요", inactiveBusinessMessage],
  retry: ["서류 확인을 완료하지 못했어요", "서류 상세에서 같은 파일로 다시 확인할 수 있어요."],
};

export function ReplacementReview({ documentId, versionId, fromList, dismissed = false, onDismiss, actionClass, onFinish, onReupload }: {
  documentId: string;
  versionId: string;
  fromList: boolean;
  dismissed?: boolean;
  onDismiss: () => void;
  actionClass: string;
  onFinish: (verified: boolean) => void;
  onReupload: (current?: string) => void;
}) {
  const { accessToken, companyId, hasPermission } = useCompanyTeamSession();
  const canReadProfile = hasPermission("COMPANY_INFORMATION_VIEW");
  const [profile, setProfile] = useState<CompanyBasicProfileResponse | null>(null);
  const [review, setReview] = useState<Review>({ state: "waiting" });
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (!canReadProfile) return;
    let active = true;
    void getCompanyBasicProfile(accessToken, companyId).then(data => {
      if (active && data.companyId === companyId) setProfile(data);
    }).catch(() => { if (active) setProfile(null); });
    return () => { active = false; };
  }, [accessToken, canReadProfile, companyId]);

  useEffect(() => {
    let active = true;
    let timer: number | undefined;
    // 업로드 접수 직후에는 기존 판본이 여전히 현재 서류다. 새 판본의 검증 결과만 확인한다.
    async function check() {
      try {
        const data = await getCompanyDocument(accessToken, documentId);
        if (!active) return;
        const next = result(data, documentId, versionId);
        if (next.state === "waiting") timer = window.setTimeout(check, 1000);
        else setReview(next);
      } catch {
        if (active) setReview({ state: "unavailable" });
      }
    }
    void check();
    return () => { active = false; window.clearTimeout(timer); };
  }, [accessToken, documentId, versionId, reload]);

  // 대기 창을 닫은 뒤에도 실패 안내는 해당 서류에 남긴다.
  useEffect(() => {
    if (dismissed && review.state === "verified") onFinish(true);
  }, [dismissed, review.state, onFinish]);

  function retry() {
    setReview({ state: "waiting" });
    setReload(value => value + 1);
  }
  const canReupload = review.state === "reupload" || review.state === "inactive";
  if (dismissed) {
    if (review.state === "waiting" || review.state === "verified") return <button className={actionClass} disabled>확인 중…</button>;
    return <>
      <span role="alert" className="self-center break-keep text-sm text-danger">
        {review.state === "unavailable" ? "상태를 확인하지 못했어요." : notices[review.state][1]}
      </span>
      <button className="h-9 rounded-lg border border-grayscale-200 bg-white px-4 text-base font-semibold text-grayscale-800" onClick={() => onFinish(false)}>닫기</button>
      {review.state === "unavailable" && <button className={actionClass} onClick={retry}>상태 다시 확인</button>}
      {canReupload && <button className={actionClass} onClick={() => onReupload()}>다시 업로드하기</button>}
    </>;
  }
  const basic = canReadProfile ? profile : null;
  if (review.state === "waiting") {
    const size = fromList ? 80 : 120;
    return <ReferenceDialog title="" variant="flow" onClose={() => fromList ? onDismiss() : onFinish(false)}
      panelClassName="bg-transparent! p-0! text-center [&>button]:sr-only [&>button:focus-visible]:not-sr-only">
      <div role="status" className={fromList ? "pt-4" : ""}>
        <Image unoptimized loading="eager" src="/icon/figma/search-company.png" width={size} height={size} alt="" className="mx-auto" />
        <p className="mt-4 text-xl font-bold leading-7 text-white">
          {fromList ? [basic?.companyName, "회사 정보 확인 중..."].filter(Boolean).join(" ") : "사업자등록증명서 텍스트 스캔 중..."}
        </p>
      </div>
    </ReferenceDialog>;
  }

  if (review.state !== "verified") {
    const [title, message] = notices[review.state];
    const close = () => onFinish(false);
    return <ReferenceDialog title={title} variant="notice" icon="warning" onClose={close} footer={<>
      <OnboardingButton secondary onClick={close}>닫기</OnboardingButton>
      {review.state === "unavailable" && <OnboardingButton onClick={retry}>상태 다시 확인</OnboardingButton>}
      {canReupload && <OnboardingButton onClick={() => onReupload()}>다시 업로드하기</OnboardingButton>}
    </>}>{message}</ReferenceDialog>;
  }

  const { fields } = review;
  const reupload = () => onReupload(versionId);
  const finish = () => onFinish(true);
  return <ReferenceDialog title={fields.companyName + "\n회사가 맞나요?"} variant="flow"
    leading={<BackButton onClick={reupload} />} panelClassName="pr-6! [--grayscale-900:#343a40] [&>button]:sr-only [&>button:focus-visible]:not-sr-only"
    titleClassName="-mt-0.5" footerGap={128} onClose={finish} footer={<>
      <OnboardingButton secondary onClick={reupload}>다시 업로드하기</OnboardingButton>
      <OnboardingButton onClick={finish}>다음</OnboardingButton>
    </>}>
    <CompanyInformationConfirmation registrationStep hideActions company={{
      ...fields,
      address: fields.businessAddress,
      primaryIndustryName: basic?.primaryIndustry?.name ?? null,
      telephoneNumber: basic?.telephoneNumber ?? null,
    }} />
  </ReferenceDialog>;
}
