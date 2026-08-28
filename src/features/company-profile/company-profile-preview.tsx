"use client";

import { useState } from "react";

const menuItems = ["회사 정보", "회사 서류함", "함께하는 팀원", "회사 합치기"] as const;

export function CompanyProfilePreview() {
  const [canManage, setCanManage] = useState(true);

  return (
    <div className="mx-auto w-full max-w-[1180px] px-6 py-10">
      <div className="mb-8 flex items-center justify-between rounded-xl bg-primary-50 px-5 py-4">
        <div>
          <p className="type-body-7 font-semibold text-primary-500">MAT-161 임시 미리보기</p>
          <p className="mt-1 type-body-8 text-grayscale-500">로그인과 Backend 연결 없이 화면과 권한 분기만 확인합니다.</p>
        </div>
        <div className="flex rounded-lg bg-white p-1 shadow-sm">
          <ModeButton active={canManage} label="편집 · 관리 권한" onClick={() => setCanManage(true)} />
          <ModeButton active={!canManage} label="조회 전용" onClick={() => setCanManage(false)} />
        </div>
      </div>

      <div className="grid grid-cols-[190px_minmax(0,1fr)] gap-14">
        <aside>
          <p className="px-4 type-caption-1 text-grayscale-400">나의 메이트</p>
          <nav aria-label="미리보기 메뉴" className="mt-4 space-y-1">
            {menuItems
              .filter((item) => canManage || item === "회사 정보" || item === "함께하는 팀원")
              .map((item) => (
                <div
                  className={`rounded-lg px-4 py-3 type-body-7 ${item === "회사 정보" ? "bg-grayscale-100 text-grayscale-800" : "text-grayscale-500"}`}
                  key={item}
                >
                  {item}
                </div>
              ))}
          </nav>
          <div className="mt-6 space-y-1 border-t border-grayscale-100 pt-5">
            <div className="px-4 py-3 type-body-7 text-grayscale-500">알림 설정</div>
            <div className="px-4 py-3 type-body-7 text-grayscale-500">설정 및 관리</div>
            <div className="px-4 py-3 type-body-7 text-grayscale-400">로그아웃</div>
          </div>
        </aside>

        <main className="min-w-0">
          <section>
            <p className="type-caption-1 text-primary-400">나의 메이트</p>
            <h1 className="mt-3 type-heading-5 text-grayscale-900">(주)파인엠이에스 사장님!<br />메이트에 오신 것을 환영해요!</h1>
            <p className="mt-3 type-body-8 text-grayscale-500">우리 회사에 딱 맞는 공고와 실시간 알림을 받아보세요.</p>
          </section>

          <section className="mt-8 border-b border-grayscale-100 pb-8">
            <div className="flex items-start justify-between gap-6">
              <div className="flex items-center gap-4">
                <div className="grid size-14 place-items-center rounded-full bg-[#fff4d8] text-2xl">👷</div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="type-heading-6 text-grayscale-900">(주)파인엠이에스</h2>
                    <span className="rounded bg-green-50 px-2 py-1 type-caption-2 font-semibold text-green-600">인증완료</span>
                  </div>
                  <p className="mt-2 type-caption-1 text-grayscale-400">사업자등록증명으로 확인된 회사입니다.</p>
                </div>
              </div>
              {canManage ? (
                <div className="flex gap-2">
                  <button className="rounded-lg bg-primary-50 px-4 py-2 type-body-8 text-primary-500" type="button">나의 서류함</button>
                  <button className="rounded-lg bg-primary-400 px-4 py-2 type-body-8 text-white" type="button">회사 정보 관리</button>
                </div>
              ) : null}
            </div>

            <div className="mt-8 grid grid-cols-3 gap-x-12 gap-y-6">
              <Information label="대표자명" value="김윤찬" />
              <Information label="사업자등록번호" value="305-81-78663" />
              <Information label="주력업종" value="지붕판금·건축물조립" />
              <Information label="주소" value="대전광역시 대덕구" />
              <Information label="전화번호" value="042-475-7731" />
              <Information label="설립일" value="2009년 2월 설립" />
            </div>
          </section>

          <section className="mt-7 grid grid-cols-2 gap-4">
            <SummaryCard label="🏗️ 25년 시공능력평가액" value="34.7억 원" />
            <SummaryCard label="📌 희망 입찰공고금액" value="1억 원 ~ 5억 원" />
          </section>

          <section className="mt-4 grid grid-cols-4 gap-3">
            <SummaryCard label="🏳️ 대표면허여부" value="미해당" compact />
            <SummaryCard label="♀ 여성기업인증여부" value="미해당" compact />
            <SummaryCard label="🤝 장애인기업인증여부" value="미해당" compact />
            <SummaryCard label="🧑‍💼 사회적기업인증여부" value="미해당" compact />
          </section>

          <p className="mt-6 type-caption-1 text-grayscale-400">
            {canManage
              ? "관리 권한이 있어 회사 서류함과 회사 정보 관리 작업을 사용할 수 있습니다."
              : "조회 전용 권한에서는 관리 버튼을 표시하지 않으며, Backend도 변경 요청을 다시 거절합니다."}
          </p>
        </main>
      </div>
    </div>
  );
}

function ModeButton({ active, label, onClick }: { readonly active: boolean; readonly label: string; readonly onClick: () => void }) {
  return (
    <button
      className={`rounded-md px-4 py-2 type-body-8 ${active ? "bg-primary-400 text-white" : "text-grayscale-500"}`}
      onClick={onClick}
      type="button"
    >
      {label}
    </button>
  );
}

function Information({ label, value }: { readonly label: string; readonly value: string }) {
  return <div><p className="type-caption-1 text-grayscale-400">{label}</p><p className="mt-2 type-body-7 text-grayscale-800">{value}</p></div>;
}

function SummaryCard({ compact = false, label, value }: { readonly compact?: boolean; readonly label: string; readonly value: string }) {
  return (
    <div className={`rounded-xl bg-grayscale-50 ${compact ? "p-5" : "p-6"}`}>
      <p className="type-caption-1 text-grayscale-500">{label}</p>
      <p className="mt-5 text-right type-body-5 font-semibold text-grayscale-800">{value}</p>
    </div>
  );
}
