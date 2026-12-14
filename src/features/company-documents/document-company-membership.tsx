"use client";

import { useEffect, useState, type ReactNode } from "react";
import type { CompanyMembershipApplicationContextResponse } from "@/data/company-membership/api-types";
import type { CompanyMembershipApplicationDraft } from "@/data/company-membership/application-form-state";
import type { BusinessRegistrationExtractedFields } from "@/data/company-onboarding/api-types";
import { BusinessNumberResult } from "@/features/company-onboarding/business-number-result";
import { CompanyMembershipApplicationClient } from "@/features/company-onboarding/company-membership-application-client";
import { verifiedCompanyContext } from "@/features/company-onboarding/verified-company-context";
import { DocumentEntryProgress, DocumentEntryStage } from "./document-entry-dialog";

export function DocumentCompanyMembership({ accessToken, document, telephone, fallback, onClose }: {
  accessToken: string;
  document: BusinessRegistrationExtractedFields;
  telephone: string | null;
  fallback: ReactNode;
  onClose: () => void;
}) {
  const [context, setContext] = useState<CompanyMembershipApplicationContextResponse | null>();
  const [applying, setApplying] = useState(false);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<CompanyMembershipApplicationDraft>();

  useEffect(() => {
    let active = true;
    void verifiedCompanyContext(accessToken, document.businessNumber)
      .then(result => { if (active) setContext(result); })
      .catch(() => { if (active) setContext(null); });
    return () => { active = false; };
  }, [accessToken, document.businessNumber]);

  if (context === undefined) return <DocumentEntryProgress title="회사 정보 확인 중..." onClose={onClose} />;
  if (!context) return <DocumentEntryStage onClose={onClose}>{fallback}</DocumentEntryStage>;
  if (applying) return <DocumentEntryStage key="membership" onClose={() => { if (!busy) onClose(); }}>
    <CompanyMembershipApplicationClient
      accessToken={accessToken}
      initialApplication={{ context, draft, onBusyChange: setBusy, onBack: selection => { setDraft(selection); setApplying(false); } }}
    />
  </DocumentEntryStage>;
  return <DocumentEntryStage onClose={onClose} offsetY={28}>
    <BusinessNumberResult
      documentBox
      result={{ state: "verified", company: context.company, document, telephone }}
      busy={false}
      onBack={onClose}
      onAction={() => setApplying(true)}
    />
  </DocumentEntryStage>;
}
