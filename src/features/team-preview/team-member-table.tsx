import type { ReactNode } from "react";
import type { CompanyPermissionPreset, CompanyTeamMemberResponse } from "@/data/company-team/api-types";
import { formatCompanyDate } from "@/data/shared/company-date";

function memberDate(value: string | null, style: "date" | "date-time" = "date") {
  return value ? formatCompanyDate(value, style).replaceAll("-", ".") : "-";
}

const roleLabels: Readonly<Record<CompanyPermissionPreset, string>> = {
  ADMIN: "관리자",
  AGENT: "대리인",
  VIEWER: "뷰어",
};

const roleTones: Readonly<Record<CompanyPermissionPreset, string>> = {
  ADMIN: "bg-primary-50 text-primary-400",
  AGENT: "bg-success-surface text-success",
  VIEWER: "bg-grayscale-50 text-grayscale-700",
};

type MemberRow = Pick<CompanyTeamMemberResponse, "membershipId" | "displayName" | "contactEmail" | "positionName" | "positionType" | "role" | "joinedAt" | "lastLoginAt">;

export function TeamMemberTable<T extends MemberRow>({ members, action }: {
  members: readonly T[];
  action: (member: T, className: string) => ReactNode;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[1000px] table-fixed border-separate border-spacing-0 whitespace-nowrap text-left text-base font-medium leading-[22px] text-grayscale-700">
        <colgroup>{[100, 371, 100, 120, 120, 159, 210].map((width, index) => <col key={index} style={{ width }} />)}</colgroup>
        <thead className="text-grayscale-600">
          <tr>
            {["이름", "이메일", "직급", "역할", "가입일", "마지막 로그인", "작업"].map((label, index) => (
              <th className={`h-[46px] font-semibold ${index === 0 ? "pl-4" : index === 1 ? "pl-1.5" : index === 6 ? "pr-4 text-right" : "pr-1.5 text-right"}`} key={label}>{label}</th>
            ))}
          </tr>
        </thead>
        <tbody className="text-grayscale-700">
          {members.map(member => (
            <tr key={member.membershipId} className={`h-[60px] ${member.positionType === "REPRESENTATIVE" ? "[&>td]:bg-grayscale-50" : ""}`}>
              <td className="truncate rounded-l-lg pl-4">{member.displayName ?? "이름 미제공"}</td>
              <td className="truncate px-1.5">{member.contactEmail}</td>
              <td className="truncate pr-1.5 text-right" title={member.positionName}>{member.positionType === "REPRESENTATIVE" ? "대표" : member.positionName}</td>
              <td className="pr-1.5 text-right">
                <span className={`inline-flex h-8 min-w-[57px] items-center justify-center rounded-md px-2.5 font-semibold ${roleTones[member.role]}`}>{roleLabels[member.role]}</span>
              </td>
              <td className="pr-1.5 text-right">{memberDate(member.joinedAt)}</td>
              <td className="pr-1.5 text-right">{memberDate(member.lastLoginAt, "date-time")}</td>
              <td className="rounded-r-lg px-4 text-right">
                {action(member, "inline-flex h-[38px] w-[74px] items-center justify-center rounded-lg bg-primary-50 font-semibold text-primary-400 hover:bg-primary-100")}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
