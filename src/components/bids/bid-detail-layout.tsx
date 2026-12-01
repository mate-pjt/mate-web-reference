import type { ReactNode } from "react";

export function BidDetailCard({
  title,
  description,
  children,
  className = "",
}: {
  readonly title: ReactNode;
  readonly description?: string;
  readonly children: ReactNode;
  readonly className?: string;
}) {
  return (
    <section className={`rounded-[20px] bg-white p-6 shadow-[0_0_20px_rgba(0,0,0,0.02)] ${className}`}>
      <header className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold leading-[25px] text-grayscale-900">{title}</h2>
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
  readonly columns?: 2 | 3 | 4;
}) {
  return (
    <dl className={`grid gap-4 ${columns === 4 ? "sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_260px]" : columns === 2 ? "sm:grid-cols-2" : "sm:grid-cols-2 md:grid-cols-3"}`}>
      {items.map((item, index) => (
        <div className="min-w-0" key={`${item.label}-${index}`}>
          <dt className="text-sm font-medium leading-5 text-grayscale-600">{item.label}</dt>
          <dd className="mt-1 break-words text-base font-semibold leading-[22px] text-grayscale-900">{item.value}</dd>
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
