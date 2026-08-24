import { PendingAwareBackLink } from "./pending-aware-back-link";

export function CompanyOnboardingShell({
  backHref,
  children,
  description,
  title,
  hideBackWhenDocumentPending = false,
  wide = false,
}: {
  readonly backHref?: string;
  readonly children: React.ReactNode;
  readonly description?: string;
  readonly title: string;
  readonly hideBackWhenDocumentPending?: boolean;
  readonly wide?: boolean;
}) {
  return (
    <section
      className={`w-full rounded-2xl border border-grayscale-100 bg-white p-8 shadow-[var(--shadow-floating)] ${
        wide ? "max-w-[760px]" : "max-w-[640px]"
      }`}
    >
      {backHref ? (
        <PendingAwareBackLink
          hiddenWhenDocumentPending={hideBackWhenDocumentPending}
          href={backHref}
        />
      ) : null}
      <header className={backHref ? "mt-6" : ""}>
        <h1 className="whitespace-pre-line type-heading-5 text-grayscale-900">{title}</h1>
        {description ? (
          <p className="mt-3 whitespace-pre-line type-body-8 text-grayscale-600">{description}</p>
        ) : null}
      </header>
      <div className="mt-8">{children}</div>
    </section>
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
