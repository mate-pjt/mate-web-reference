import type { ReactNode } from "react";

export function BidDetailCard({
  title,
  description,
  children,
  className = "",
}: {
  readonly title: string;
  readonly description?: string;
  readonly children: ReactNode;
  readonly className?: string;
}) {
  return (
    <section className={`rounded-[16px] border border-grayscale-200 bg-white p-6 ${className}`}>
      <header className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-grayscale-800 type-heading-8">{title}</h2>
          {description ? <p className="mt-1 text-grayscale-500 type-body-7">{description}</p> : null}
        </div>
      </header>
      {children}
    </section>
  );
}

export function BidDetailInfoGrid({
  items,
  columns = 3,
}: {
  readonly items: readonly { readonly label: string; readonly value: ReactNode }[];
  readonly columns?: 2 | 3;
}) {
  return (
    <dl className={`grid gap-x-8 gap-y-5 ${columns === 2 ? "sm:grid-cols-2" : "sm:grid-cols-2 xl:grid-cols-3"}`}>
      {items.map((item, index) => (
        <div className="min-w-0" key={`${item.label}-${index}`}>
          <dt className="text-grayscale-500 type-body-8">{item.label}</dt>
          <dd className="mt-1 break-words text-grayscale-800 type-body-6">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function BidDetailState({
  label,
  onRetry,
}: {
  readonly label: string;
  readonly onRetry?: () => void;
}) {
  return (
    <div className="flex min-h-24 items-center justify-center rounded-[12px] bg-grayscale-50 px-5 text-center">
      <p className="text-grayscale-600 type-body-7">{label}</p>
      {onRetry ? (
        <button className="ml-3 font-semibold text-primary-500 underline underline-offset-2" onClick={onRetry} type="button">
          다시 시도
        </button>
      ) : null}
    </div>
  );
}
