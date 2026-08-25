"use client";

import Link from "next/link";

import { previewMembers, type PreviewRole } from "./preview-contract";

const roleLabels: Readonly<Record<PreviewRole, string>> = {
  ADMIN: "관리자",
  AGENT: "대리인",
  VIEWER: "뷰어",
};

const roleTones: Readonly<Record<PreviewRole, string>> = {
  ADMIN: "bg-primary-100 text-primary-700",
  AGENT: "bg-success-surface text-success",
  VIEWER: "bg-grayscale-100 text-grayscale-600",
};

export function TeamMembersPreview() {
  return (
    <>
      <div>
        <h1 className="type-heading-5 text-grayscale-900">우리 팀원을 한곳에서 관리해요!</h1>
        <p className="mt-2 type-body-8 text-grayscale-600">팀원의 직급과 역할을 확인하고 세부 권한을 편집할 수 있어요.</p>
      </div>

      <div className="mt-8 overflow-hidden">
        <table className="w-full table-fixed border-separate border-spacing-0 text-left">
          <colgroup>
            <col className="w-[10%]" />
            <col className="w-[22%]" />
            <col className="w-[12%]" />
            <col className="w-[10%]" />
            <col className="w-[13%]" />
            <col className="w-[20%]" />
            <col className="w-[13%]" />
          </colgroup>
          <thead className="type-body-7 text-grayscale-500">
            <tr>
              {['이름', '이메일', '직급', '역할', '가입일', '마지막 로그인', '작업'].map((label) => (
                <th className="border-b border-grayscale-200 px-4 py-4 font-medium" key={label}>{label}</th>
              ))}
            </tr>
          </thead>
          <tbody className="type-body-8 text-grayscale-700">
            {previewMembers.map((member) => (
              <tr className="group" key={member.id}>
                <td className="border-b border-grayscale-100 px-4 py-5 type-body-6 text-grayscale-800">{member.name}</td>
                <td className="break-all border-b border-grayscale-100 px-4 py-5">{member.email}</td>
                <td className="border-b border-grayscale-100 px-4 py-5">
                  <span>{member.position}</span>
                </td>
                <td className="border-b border-grayscale-100 px-4 py-5">
                  <span className={`rounded-md px-2 py-1 type-caption-2 ${roleTones[member.role]}`}>{roleLabels[member.role]}</span>
                </td>
                <td className="border-b border-grayscale-100 px-4 py-5">{member.joinedAt}</td>
                <td className="border-b border-grayscale-100 px-4 py-5">{member.lastLoginAt}</td>
                <td className="border-b border-grayscale-100 px-4 py-5">
                  <Link className="rounded-lg bg-primary-100 px-3 py-2 type-body-7 text-primary-700 hover:bg-primary-200" href={`/my/team/members/${member.id}`}>편집</Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-8 flex justify-end">
        <Link className="type-body-7 text-primary-700 hover:text-primary-900" href="/my/team/positions">회사 직급 관리하기 →</Link>
      </div>

    </>
  );
}
