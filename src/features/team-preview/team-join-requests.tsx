"use client";
import { useEffect, useState } from "react";
import { FigmaToast } from "@/components/ui/figma-page";
import type { CompanyMembershipRequestReviewPageResponse } from "@/data/company-membership/review-api-types";
import { getCompanyMembershipRequests } from "@/data/company-membership/review-client";
import { useCompanyTeamSession } from "./company-team-access";
import { TeamInvitationManagerConnected } from "./team-invitation-manager";
import { TeamMembershipRequestReviewConnected } from "./team-membership-request-review";

export function TeamJoinRequests() {
  const session = useCompanyTeamSession();
  return <TeamJoinRequestsContent key={`${session.accountId}:${session.companyId}`} />;
}
function TeamJoinRequestsContent() {
  const { accessToken, companyId, hasPermission } = useCompanyTeamSession();
  const canReview = hasPermission("COMPANY_MEMBERSHIP_REQUEST_REVIEW");
  const [page, setPage] = useState(0), [attempt, setAttempt] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => { if (!notice) return; const timeout = setTimeout(() => setNotice(null), 5000); return () => clearTimeout(timeout); }, [notice]);
  const [requestId, setRequestId] = useState<number | null>(null);
  const [loaded, setLoaded] = useState<{ key: string; result: CompanyMembershipRequestReviewPageResponse | null; error: string | null } | null>(null);
  const key = `${accessToken}:${companyId}:${page}:${attempt}`;
  useEffect(() => {
    if (!canReview) return;
    let active = true;
    void getCompanyMembershipRequests(accessToken, companyId, page, 10).then(result => { if (active) setLoaded({ key, result, error: null }); }).catch(() => { if (active) setLoaded({ key, result: null, error: "합류 신청을 불러오지 못했어요." }); });
    return () => { active = false; };
  }, [accessToken, canReview, companyId, key, page]);
  const current = loaded?.key === key ? loaded : null;
  return <>
    <TeamInvitationManagerConnected requests={canReview ? { result: current?.result ?? null, loading: !current, error: current?.error ?? null, retry: () => setAttempt(value => value + 1), onPage: setPage, onReview: setRequestId } : undefined} />
    {requestId !== null && <TeamMembershipRequestReviewConnected requestId={requestId} presentation="dialog" onClose={() => setRequestId(null)} onProcessed={status => { setNotice(status === "APPROVED" ? "새 팀원의 합류를 승인했어요!" : "팀원 합류 신청을 거절했어요!"); setRequestId(null); setAttempt(value => value + 1); }} />}
    {notice && <FigmaToast>{notice}</FigmaToast>}
  </>;
}
