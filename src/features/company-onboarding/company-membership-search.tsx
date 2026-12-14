import { Button } from "@/components/ui/button";
import { TextInput } from "@/components/ui/input";
import type { CompanySearchPageResponse } from "@/data/company-membership/api-types";
import { companySearchDisplay, companySearchEdit, type CompanyMembershipApplicationDraft as Draft } from "@/data/company-membership/application-form-state";
import { CompanySearchEmpty, CompanySearchResults } from "./company-search-results";

export type Search =
  | { state: "idle" }
  | { state: "waiting" | "loading"; query: string }
  | { state: "ready"; query: string; page: CompanySearchPageResponse }
  | { state: "failed"; query: string; page: number; error: string };

export function CompanyMembershipSearch({
  busy, error, my, queryInput, search, selection, editQuery, runSearch, onSelect, confirmCompany, onRegister,
}: {
  readonly busy: boolean;
  readonly error: string | null;
  readonly my: boolean;
  readonly queryInput: string;
  readonly search: Search;
  readonly selection: Draft | null;
  readonly editQuery: (value: string) => void;
  readonly runSearch: (query: string, page: number) => void;
  readonly onSelect: (companyId: number) => void;
  readonly confirmCompany: (draft: Draft) => void;
  readonly onRegister?: () => void;
}) {
  function submitSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (search.state === "waiting" || search.state === "failed") void runSearch(search.query, 0);
  }

  const hasResults = search.state === "ready" && search.page.content.length > 0;
  const empty = search.state === "ready" && !hasResults;
  const loading = search.state === "loading";
  const input = queryInput.trim();
  return (
    <div data-membership-screen="search" data-results={hasResults || loading ? selection ? "selected" : "unselected" : undefined}>
      <fieldset disabled={busy} className="min-w-0">
        <div className={`flex min-w-0 flex-col ${my ? "min-h-[529px]" : "min-h-[402px]"}`}>
          <form onSubmit={submitSearch}>
            <TextInput aria-label="회사명 또는 사업자등록번호" autoComplete="off"
              className="flex! w-full! [&>div]:px-[11px] [&_input]:text-base [&_input]:font-medium [&_input]:leading-[22px] [&_input]:text-grayscale-700"
              onPaste={event => {
                const { value, selectionStart, selectionEnd } = event.currentTarget;
                if (value === queryInput || selectionStart !== 0 || selectionEnd !== value.length) return;
                event.preventDefault();
                editQuery(event.clipboardData.getData("text/plain").replace(/[\r\n]/g, ""));
              }}
              onValueChange={next => editQuery(companySearchEdit(queryInput, next))}
              placeholder={my ? "회사 이름 또는 사업자번호 10자리를 입력해 주세요." : "회사 이름 또는 사업자번호 10자리를 입력해주세요."} value={companySearchDisplay(queryInput)} />
            <p className="mt-2 min-h-5 pl-2 text-sm font-semibold leading-5 text-grayscale-600" aria-live="polite">
              {empty || (loading && !my) ? null : !input ? "띄어쓰기 없이 붙여 써도 비슷한 회사를 찾아 드려요."
                : search.state === "idle" ? /^[\d\s-]+$/.test(input)
                  ? <><span className="text-primary-400">{input.replace(/\D/g, "").length}/10</span> 자리를 입력했어요.</>
                  : "두 글자 이상 입력해 주세요."
                : search.state !== "failed" && "아래 목록에서 내 회사를 선택해 주세요."}
            </p>
          </form>
          {loading && <div role="status" className={`text-center ${my ? "mt-[93px]" : "mt-[90px]"}`}>
            <svg aria-hidden viewBox="0 0 80 80" className="mx-auto size-20 animate-spin fill-none" strokeWidth="6.67">
              <circle cx="40" cy="40" r="30" className="stroke-grayscale-200" />
              <circle cx="40" cy="40" r="30" strokeDasharray="71 118" strokeLinecap="round" className="origin-center -rotate-45 stroke-primary-400" />
            </svg>
            <p className="mt-4 text-lg font-bold leading-[25px]">회사를 찾고 있어요!</p>
          </div>}
          {search.state === "failed" && <div className="mt-6 rounded-xl bg-danger-surface p-5 text-center">
            <p className="type-body-8 text-danger" role="alert">{search.error}</p>
            <Button className="mt-4" onClick={() => void runSearch(search.query, search.page)} size="sm">다시 검색</Button>
          </div>}
          {search.state === "ready" && hasResults && <CompanySearchResults my={my} selected={selection?.companyId}
            onPageChange={page => void runSearch(search.query, page)}
            onSelect={onSelect}
            page={search.page} />}
          {busy && <p className="mt-2 text-center text-sm text-grayscale-600" role="status">소속 신청 정보를 확인하고 있어요.</p>}
          {error && <p className="mt-2 text-center text-sm text-danger" role="alert">{error}</p>}
          {(empty || search.state === "idle" || (!my && hasResults)) && <CompanySearchEmpty my={my} searched={empty} onRegister={onRegister} />}
        </div>
      </fieldset>
      <Button className="h-16 w-full!" disabled={busy || !selection} onClick={() => { if (selection) confirmCompany(selection); }} size="xxl">다음</Button>
    </div>
  );
}
