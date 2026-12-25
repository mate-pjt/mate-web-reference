import Link from "@/components/ui/fixture-link";
import type { OpeningCompany } from "@/data/bid-analysis/opening-types";

/** 개찰에 참여한 업체의 이름. 투찰 성적을 모은 업체면 누르면 그 성적으로 간다. */
export function CompanyName({ company: { bidderId, companyName } }: { readonly company: OpeningCompany }) {
  const name = companyName ?? "업체명 미제공";
  return bidderId ? <Link className="hover:text-primary-400" href={`/analysis/companies/${bidderId}`}>{name}</Link> : name;
}
