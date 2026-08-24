import type { Metadata } from "next";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { previewMembers } from "@/features/team-preview/preview-contract";
import { TeamPreviewLayout } from "@/features/team-preview/team-preview-layout";
import { noIndexRobots } from "@/lib/metadata";

export const metadata: Metadata = { title: "함께하는 팀원", robots: noIndexRobots };

const roleLabels = { ADMIN: "관리자", AGENT: "대리인", VIEWER: "뷰어" } as const;

export default function TeamPage() {
  return (
    <TeamPreviewLayout current="members">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="type-heading-5 text-grayscale-900">우리 팀원을 한곳에서 관리해요</h1>
          <p className="mt-2 type-body-8 text-grayscale-600">직급과 역할, 세부 권한을 확인하고 조정할 수 있어요.</p>
        </div>
        <Button disabled size="lg">팀원 초대하기</Button>
      </div>

      <div className="mt-8 overflow-hidden rounded-xl border border-grayscale-200">
        <table className="w-full border-collapse text-left">
          <thead className="bg-grayscale-50 type-body-7 text-grayscale-600">
            <tr>
              <th className="px-5 py-4">이름</th>
              <th className="px-5 py-4">이메일</th>
              <th className="px-5 py-4">직급</th>
              <th className="px-5 py-4">역할</th>
              <th className="px-5 py-4">작업</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-grayscale-200">
            {previewMembers.map((member) => {
              return (
                <tr className="type-body-8 text-grayscale-700" key={member.id}>
                  <td className="px-5 py-4 type-body-6 text-grayscale-800">{member.name}</td>
                  <td className="px-5 py-4">{member.email}</td>
                  <td className="px-5 py-4">
                    {member.position}
                    {member.representative ? <span className="ml-2 rounded-full bg-primary-100 px-2 py-1 type-caption-2 text-primary-700">대표자</span> : null}
                  </td>
                  <td className="px-5 py-4">{roleLabels[member.role]}</td>
                  <td className="px-5 py-4">
                    <Link className="type-body-7 text-primary hover:text-primary-700" href={`/my/team/members/${member.id}`}>편집</Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <section className="mt-8 rounded-xl border border-dashed border-grayscale-300 p-5">
        <h2 className="type-body-2 text-grayscale-800">소속 신청 대기</h2>
        <p className="mt-2 type-body-8 text-grayscale-600">가입 신청 조회·승인 API가 추가되면 직급과 권한을 편집한 뒤 승인하는 흐름을 연결합니다.</p>
      </section>
    </TeamPreviewLayout>
  );
}
