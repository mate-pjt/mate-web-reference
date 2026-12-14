import { useEffect, useState } from "react";
import { MyPageShell } from "@/components/my-page-shell";
import type {
  CompanyMembershipCompanySummaryResponse as Company,
  CompanyMembershipRequestResponse as Request,
  CreateCompanyMembershipRequest,
} from "@/data/company-membership/api-types";
import { normalizeCompanySearchQuery, type CompanyMembershipApplicationDraft as Draft } from "@/data/company-membership/application-form-state";
import type { MembershipFrame } from "@/data/reference-preview/figma-onboarding";
import { CompanyMembershipApplicationForm } from "@/features/company-onboarding/company-membership-application-form";
import { CompanyMembershipRequestStatus } from "@/features/company-onboarding/company-membership-request-status";
import { CompanyMembershipSearch, type Search } from "@/features/company-onboarding/company-membership-search";
import { CompanyOnboardingShell } from "@/features/company-onboarding/company-onboarding-shell";
import { BackButton } from "./figma-onboarding-ui";

const account = { accountName: "김인중", googleVerifiedEmail: "injoong928@gmail.com" };
const positions = ["사원", "대리", "과장", "차장", "부장", "이사", "실장"].map((name, index) => ({ name, positionId: index + 1 }));
const companies: Company[] = [
  { companyId: 1, companyName: "(주)파인엠이에스", verificationStatus: "VERIFIED", businessNumber: "3058178663",
    maskedRepresentativeName: "김*찬", baseAddress: "대전광역시 대덕구", primaryIndustryName: "금속창호∙지붕∙건축물조립공사업" },
  { companyId: 2, companyName: "(주)파인메이트", verificationStatus: "VERIFIED", businessNumber: "3052348123",
    maskedRepresentativeName: "박*연", baseAddress: "서울특별시 강남구" },
  { companyId: 3, companyName: "(주)파인엠이에스건설", verificationStatus: "VERIFIED", businessNumber: "3058148789",
    maskedRepresentativeName: "이*현", baseAddress: "경기도 성남시 분당구" },
];
// 선택 전후 시안의 예시 번호가 달라 최초 진입한 시안의 번호를 신청까지 유지한다.
const myCompanies = companies.slice(0, 2);
const selectedCompanies = [companies[0], { ...companies[1], businessNumber: "3052312345" }];
const signupPosition = "매니저";
const message = "승인부탁드립니다.";
const date = "2026-08-26T00:00:00+09:00";

type Screen =
  | { step: "search"; selection: Draft | null }
  | { step: "apply"; form: "confirm" | "role" | "message"; draft: Draft }
  | { step: "status"; request: Request };

function requestFor(company: Company, command: CreateCompanyMembershipRequest, rejected = false): Request {
  return {
    requestId: 1, version: 0, status: rejected ? "REJECTED" : "PENDING", company,
    requestedRepresentative: command.representative,
    requestedPositionId: command.positionId ?? null,
    requestedPositionName: positions.find(position => position.positionId === command.positionId)?.name ?? null,
    proposedPositionName: command.proposedPositionName ?? null,
    message: command.message ?? null,
    rejectionReason: rejected ? "회사를 잘못 신청 하시는것같습니다." : null,
    createdAt: date, updatedAt: date, completedAt: rejected ? date : null,
  };
}

function emptyDraft(companyId: number): Draft {
  return { companyId, representative: null, position: { kind: "NONE" }, message: "" };
}

function startScreen(frame: MembershipFrame, my: boolean): Screen {
  const draft = emptyDraft(companies[0].companyId);
  switch (frame) {
    case "pending":
    case "rejected":
      return { step: "status", request: requestFor(companies[0], { companyId: draft.companyId, representative: true, message }, frame === "rejected") };
    case "message":
    case "written":
      return { step: "apply", form: "message", draft: {
        ...draft,
        representative: my,
        position: my ? draft.position : { kind: "PROPOSED", name: signupPosition },
        message: frame === "written" ? message : "",
      } };
    case "typed":
    case "custom":
      return { step: "apply", form: "role", draft: { ...draft, representative: false, position: { kind: "PROPOSED", name: frame === "typed" ? (my ? "예)매니저, 팀장" : signupPosition) : "" } } };
    case "positions":
    case "teamHover":
    case "representative":
      return { step: "apply", form: "role", draft: { ...draft, representative: frame === "teamHover" ? null : frame === "representative" } };
    case "confirm":
      return { step: "apply", form: "confirm", draft };
    default:
      return { step: "search", selection: frame === "selected" ? draft : null };
  }
}

function searchFor(value: string, choices: Company[], initial?: MembershipFrame): Search {
  const result = normalizeCompanySearchQuery(value);
  if (!result.valid) return { state: "idle" };
  const { query } = result;
  if (initial === "loading") return { state: "loading", query };
  const content = initial === "absent" ? [] : choices.filter(company =>
    company.companyName.includes(query.replace(/\s/g, "")) || company.businessNumber === query);
  return { state: "ready", query, page: { content, page: 0, size: 5, totalElements: content.length, totalPages: 1 } };
}

export function FigmaMembership({ frame, my, onBack, onRegister, onSubmitted, onCancel, onBackToCompany }: {
  frame: MembershipFrame;
  my: boolean;
  onBack: () => void;
  onRegister: () => void;
  onSubmitted: () => void;
  onCancel: () => void;
  onBackToCompany?: () => void;
}) {
  const choices = !my ? companies : frame === "selected" ? selectedCompanies : myCompanies;
  const [screen, setScreen] = useState(() => startScreen(frame, my));
  const [query, setQuery] = useState(frame === "short" ? "파" : frame === "partial" ? "30581" :
    frame === "absent" ? "3058178663" : frame === "empty" ? "" : "파인");
  const [search, setSearch] = useState(() => searchFor(query, choices, frame));
  const status = screen.step === "status";
  useEffect(() => {
    if (search.state !== "waiting") return;
    const timer = setTimeout(() => setSearch(searchFor(search.query, choices)), 300);
    return () => clearTimeout(timer);
  }, [search, choices]);

  function editQuery(value: string) {
    const result = normalizeCompanySearchQuery(value);
    setQuery(value);
    setScreen({ step: "search", selection: null });
    setSearch(result.valid ? { state: "waiting", query: result.query } : { state: "idle" });
  }

  function content() {
    if (screen.step === "status") return <CompanyMembershipRequestStatus preview my={my}
      request={screen.request} account={account} cancelling={false} error={null}
      onCancel={() => { editQuery(""); onCancel(); }} onStartAgain={() => editQuery("")} />;
    if (screen.step === "apply") {
      const company = choices.find(item => item.companyId === screen.draft.companyId)!;
      return <CompanyMembershipApplicationForm my={my} context={{ ...account, company, positions, availability: "AVAILABLE" }}
        initialDraft={screen.draft} initialStep={screen.form} error={null} submitting={false}
        initialMessageCount={frame === "written" && screen.form === "message" ? 0 : undefined}
        onBack={onBackToCompany ?? (selection => setScreen({ step: "search", selection }))}
        onSubmit={command => {
          setScreen({ step: "status", request: requestFor(company, command) });
          onSubmitted();
        }} />;
    }
    return <CompanyMembershipSearch my={my} queryInput={query} search={search} selection={screen.selection}
      busy={false} error={null} editQuery={editQuery} runSearch={value => setSearch(searchFor(value, choices))}
      onRegister={onRegister}
      onSelect={companyId => {
        if (screen.selection?.companyId !== companyId) setScreen({ step: "search", selection: emptyDraft(companyId) });
      }}
      confirmCompany={draft => setScreen({ step: "apply", form: "confirm", draft })} />;
  }

  // 팀원 카드에 마우스를 올린 시안은 직급 목록이 열리기 전 상태다.
  const teamHover = frame === "teamHover" ? `
    [&_[data-roles]:not(:has([aria-pressed=true])):not(:hover)>button:last-child]:bg-[#343a40]
    [&_[data-roles]:not(:has([aria-pressed=true])):not(:hover)>button:last-child]:text-white
    xl:[&[data-company-entry=my]_[data-membership-screen=role]:not(:has([aria-pressed=true]))>:is(h2,[data-roles])]:translate-x-4` : "";

  return <div data-company-entry={my ? "my" : "signup"}
    className={`relative flex min-h-[calc(100dvh-56px)] justify-center px-4 py-6 ${my && !status ? "items-start pt-[142px]" : "items-center"}
      ${teamHover}`}>
    {my && status && <div className="absolute inset-x-0 top-0">
      <MyPageShell preview current="company" visible={["company", "alerts", "settings"]}><span /></MyPageShell>
    </div>}
    <CompanyOnboardingShell backButton={screen.step === "search" ? <BackButton onClick={onBack} /> : null}
      title={"이미 등록된 회사가 있다면\n소속 신청해 볼까요?"}>
      {content()}
    </CompanyOnboardingShell>
  </div>;
}
