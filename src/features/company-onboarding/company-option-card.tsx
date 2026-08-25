import Link from "next/link";
import Image from "next/image";

export function CompanyOptionCard({
  description,
  href,
  iconSrc,
  recommended = false,
  title,
}: {
  readonly description: string;
  readonly href: string;
  readonly iconSrc: string;
  readonly recommended?: boolean;
  readonly title: string;
}) {
  return (
    <Link
      className={`group relative flex min-h-52 flex-col items-center justify-center rounded-2xl border p-6 text-center transition-colors ${
        recommended
          ? "border-grayscale-800 bg-grayscale-800 text-white hover:bg-grayscale-700"
          : "border-grayscale-100 bg-grayscale-50 text-grayscale-800 hover:border-primary-300 hover:bg-primary-100"
      }`}
      href={href}
    >
      {recommended ? (
        <span className="absolute top-5 rounded-md bg-white px-2 py-1 type-caption-2 text-primary">Mate 추천</span>
      ) : null}
      <span className={`flex size-16 items-center justify-center rounded-2xl ${recommended ? "bg-white/10" : "bg-white"}`}>
        <Image aria-hidden alt="" height={40} src={iconSrc} width={40} />
      </span>
      <strong className="mt-5 type-heading-9">{title}</strong>
      <span className={`mt-3 type-body-8 ${recommended ? "text-grayscale-300" : "text-grayscale-600"}`}>
        {description}
      </span>
    </Link>
  );
}
