import { PendingAwareBackLink } from "./pending-aware-back-link";
import { CompanyEntryBoundary } from "./company-entry-boundary";

export function CompanyOnboardingShell({
  backHref,
  backButton,
  children,
  description,
  title,
  hideBackWhenDocumentPending = false,
  wide = false,
}: {
  readonly backHref?: string;
  readonly backButton?: React.ReactNode;
  readonly children: React.ReactNode;
  readonly description?: string;
  readonly title: string;
  readonly hideBackWhenDocumentPending?: boolean;
  readonly wide?: boolean;
}) {
  return (
    <CompanyEntryBoundary><section
      className={`w-full rounded-[20px] bg-white p-6 pr-[22px] [[data-company-entry=signup]_&]:shadow-[inset_0_0_0_1px_var(--color-grayscale-200)] [&:has([data-membership-screen])]:relative [&:has([data-membership-screen])]:text-[#343a40] [&:has([data-company-start],[data-registration-methods])]:text-[#343a40]
        [&:has([data-signup-attachment])]:pr-6 [[data-company-entry=signup]_&:has([data-signup-attachment])]:shadow-none
        [[data-company-entry=signup]_&:has([data-membership-screen])]:mb-14
        [[data-company-entry=signup]_&:has([data-membership-screen],[data-company-start],[data-registration-methods])]:pr-6
        [[data-company-entry=signup]_&:has([data-company-start],[data-membership-screen],[data-registration-methods])]:shadow-[inset_0_0_0_1px_#e9ecef,0_0_40px_#3182f60a]
        [[data-company-entry=signup]_&:has([data-membership-status=pending])]:max-w-[604px] [[data-company-entry=signup]_&:has([data-membership-status=pending])]:rounded-3xl
        xl:[[data-company-entry=signup]_&:has([data-membership-screen=confirm],[data-results])]:mb-0!
        xl:[[data-company-entry=signup]_&:has([data-membership-screen=confirm],[data-results=unselected])]:-translate-x-7
        [&:has([data-document-processing])>header]:hidden [&:has([data-document-processing])>a]:hidden [&:has([data-document-processing])>div:last-child]:mt-0! [&:has([data-document-processing])]:bg-transparent! [&:has([data-document-processing])]:shadow-none! [&:has([data-document-processing])]:p-0! [&:has([data-registration-complete])>header]:hidden [&:has([data-registration-complete])>a]:hidden [&:has([data-registration-complete])>div:last-child]:mt-0! [&:has([data-onboarding-step-title])>header]:hidden [&:has([data-membership-status])>a]:hidden [&:has([data-membership-status])>div:last-child]:mt-0! [&_[data-membership-status]_[data-onboarding-step-title]]:text-xl! [&_[data-membership-status]_[data-onboarding-step-title]]:leading-7! [[data-company-entry=my]_&:has([data-membership-screen])>header]:mt-8 [[data-company-entry=my]_&:has([data-company-choice])>header]:mt-8 [&:has([data-onboarding-step-title])>div:last-child]:mt-6 [&:has([data-onboarding-step-back])>a]:hidden [&:has([data-onboarding-step-back])>div:last-child]:mt-0! [&_[data-onboarding-step-title]]:text-xl [&_[data-onboarding-step-title]]:leading-7 [[data-company-entry=my]_&:has([data-membership-status])]:max-w-[592px]! [[data-company-entry=my]_&]:rounded-none [[data-company-entry=my]_&]:p-0 [[data-company-entry=my]_&_[data-onboarding-step-title]]:text-2xl [[data-company-entry=my]_&_[data-onboarding-step-title]]:leading-[34px] ${
        wide ? "max-w-[692px] [[data-company-entry=my]_&]:max-w-[594px]" : "max-w-[640px] [[data-company-entry=my]_&]:max-w-[594px]"
      }`}
    >
      {backButton ?? (backHref ? (
        <PendingAwareBackLink
          hiddenWhenDocumentPending={hideBackWhenDocumentPending}
          href={backHref}
        />
      ) : null)}
      <header className={backButton || backHref ? "mt-6" : ""}>
        <h1 className="whitespace-pre-line text-xl font-bold leading-7 [[data-company-entry=my]_&]:text-2xl [[data-company-entry=my]_&]:leading-[34px]">{title}</h1>
        {description ? (
          <p className="mt-3 whitespace-pre-line text-base font-medium leading-[22px] text-grayscale-600">{description}</p>
        ) : null}
      </header>
      <div className="mt-6">{children}</div>
    </section></CompanyEntryBoundary>
  );
}

export function ContractPendingNotice({ children }: { readonly children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-primary-200 bg-primary-100 px-4 py-3 type-body-8 text-primary-800">
      <strong className="mr-2 type-body-6">Backend API 준비 전 미리보기</strong>
      {children}
    </div>
  );
}
