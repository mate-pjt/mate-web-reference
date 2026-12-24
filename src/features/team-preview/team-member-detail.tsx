import Image from "next/image";
import type { ReactNode } from "react";
import Link from "@/components/ui/fixture-link";
import type { CompanyTeamMemberResponse } from "@/data/company-team/api-types";
import { formatCompanyDate } from "@/data/shared/company-date";

const roleLabels = { VIEWER: "뷰어", AGENT: "대리인", ADMIN: "관리자" };
const roleTones = { VIEWER: "bg-grayscale-50 text-grayscale-700", AGENT: "bg-success-surface text-success", ADMIN: "bg-primary-50 text-primary-400" };

function lastLogin(value: string | null) {
  if (!value) return "-";
  const [date, time] = formatCompanyDate(value, "date-time").split(" ");
  if (!time) return "-";
  const [hour, minute] = time.split(":").map(Number);
  return `${date.replaceAll("-", ".")} ${hour < 12 ? "오전" : "오후"} ${hour % 12 || 12}:${String(minute).padStart(2, "0")}`;
}

export function TeamMemberProfile({ member, lockedRepresentative, children }: {
  member: Pick<CompanyTeamMemberResponse, "lastLoginAt" | "joinedAt" | "birthDate" | "mobilePhone" | "profileImageUrl" | "displayName" | "role" | "contactEmail">;
  children?: ReactNode;
  lockedRepresentative: boolean;
}) {
  const details = [
    ["마지막 로그인", lastLogin(member.lastLoginAt)],
    ["가입일", member.joinedAt ? formatCompanyDate(member.joinedAt).replaceAll("-", ".") : "-"],
    ["생년월일", member.birthDate?.replaceAll("-", ".") || "-"],
    ["핸드폰번호", member.mobilePhone?.replace(/^(01\d)(\d{3,4})(\d{4})$/, "$1.$2.$3") || "-"],
  ];
  return <section className="rounded-[20px] bg-white p-6 shadow-[0_0_40px_#0000000a]">
    <div className="flex min-h-20 items-center gap-6">
      <div className="grid size-20 shrink-0 place-items-center overflow-hidden rounded-full bg-grayscale-50">
        {member.profileImageUrl
          ? <Image src={member.profileImageUrl} unoptimized referrerPolicy="no-referrer" width={80} height={80} className="size-full object-cover" alt="" />
          : <Image src="/icon/24dp/ceo.svg" width={60} height={60} alt="" />}
      </div>
      <div className="min-w-0">
        <h1 className="flex flex-wrap items-center gap-2 break-all text-2xl font-bold leading-[34px]">{member.displayName ? `${member.displayName}님` : "이름 미제공"} <span className={`inline-flex h-7 items-center rounded-md px-2.5 text-sm font-semibold leading-5 ${roleTones[member.role]}`}>{roleLabels[member.role]}</span></h1>
        {/* 마지막 로그인 시각이 있으면 소셜 계정이 연결된 팀원이다. 응답에 어느 로그인 방법인지는 없다. */}
        <p className="mt-2 break-all text-sm font-medium leading-5 text-grayscale-500">{member.contactEmail}{member.lastLoginAt && " · 소셜 계정 연동됨"}</p>
      </div>
      {children}
    </div>
    <dl className="mt-6 grid gap-2 sm:grid-cols-2">{details.map(([label, value]) =>
      <div key={label} className="min-h-[94px] rounded-xl bg-grayscale-50 p-4">
        <dt className="text-sm font-medium leading-5 text-grayscale-600">{label}</dt>
        <dd className="mt-5 text-base font-semibold leading-[22px]">{value}</dd>
      </div>)}</dl>
    {lockedRepresentative && <p className="mt-4 flex items-center gap-1 rounded-xl bg-primary-50 p-5 text-base font-semibold leading-[22px] text-primary-400">
      <Image src="/icon/24dp/exclamation.svg" width={20} height={20} alt="" />
      대표자는 직급과 모든 권한을 변경할 수 없어요.
    </p>}
  </section>;
}

export function TeamMemberActions({ fullPage, children, onBack }: { fullPage: boolean; children: ReactNode; onBack?: () => void }) {
  const backClassName = "flex h-16 max-w-[200px] flex-1 items-center justify-center rounded-2xl bg-grayscale-50 text-center text-lg font-bold leading-[25px] text-grayscale-600";
  return <div className={fullPage ? "fixed inset-x-0 bottom-0 z-30 mb-0! bg-white px-5" : ""}>
    <div className="mx-auto flex min-h-[110px] max-w-[760px] items-center justify-end gap-2">
      {children && <div className="mr-auto hidden items-center gap-6 md:flex">
        <Image src="/icon/figma/team-save.png" width={64} height={64} alt="" />
        <p className="text-xl font-bold leading-7 text-grayscale-800">바꾼 내용을 저장할까요?<br />저장하기를 눌러야 반영돼요.</p>
      </div>}
      {onBack ? <button type="button" className={backClassName} onClick={onBack}>목록으로 돌아가기</button>
        : <Link href="/my/team" className={backClassName}>목록으로 돌아가기</Link>}
      {children}
    </div>
  </div>;
}
