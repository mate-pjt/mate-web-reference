"use client";

import { useEffect, useRef, useState } from "react";
import { DocumentEntryExit } from "./document-entry-dialog";
import { CompanyDocumentRegistrationClient } from "@/features/company-onboarding/company-document-registration-client";
import { useCompanyTeamSession } from "@/features/team-preview/company-team-access";

export function DocumentEntry({ onClose }: { onClose: (action: "registered" | "refresh" | "close") => void }) {
  const { accessToken, accountId, refreshContext } = useCompanyTeamSession();
  const [leaving, setLeaving] = useState(false);

  const stage = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!leaving) stage.current?.querySelector<HTMLElement>('[role="dialog"]')?.focus();
  }, [leaving]);

  return <>
    {leaving && <DocumentEntryExit onLeave={() => onClose("close")} onStay={() => setLeaving(false)} />}
    <div ref={stage} hidden={leaving}>
      <CompanyDocumentRegistrationClient
        key={accountId}
        accessToken={accessToken}
        accountId={accountId}
        refreshAuthentication={refreshContext}
        onCloseDocumentBox={action => { if (action === "leave") setLeaving(true); else onClose(action); }}
      />
    </div>
  </>;
}
