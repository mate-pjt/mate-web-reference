"use client";
import type { ReactNode } from "react";
import Image from "@/components/ui/figma-image";

export function TeamRequestRow({ kind, email, description, actions }: { kind: "invitation" | "request"; email: ReactNode; description: ReactNode; actions: ReactNode }) {
  return <div className="flex min-h-[78px] items-center gap-4 px-4 text-grayscale-700"><span className={`inline-flex h-8 w-[76px] shrink-0 items-center justify-center rounded-lg text-base font-semibold leading-[22px] ${kind === "request" ? "bg-[#fff9ef] text-[#e89300]" : "bg-primary-50 text-primary-400"}`}>{kind === "request" ? "합류신청" : "초대보냄"}</span><div className="min-w-0"><p className="truncate text-base font-semibold leading-[22px]">{email}</p><div className="mt-1 text-sm font-medium leading-5 text-grayscale-600">{description}</div></div><div className="ml-auto flex shrink-0 items-center gap-2">{actions}</div></div>;
}
export const teamRequestButtonClass = "h-[38px] w-[88px] rounded-lg bg-grayscale-50 text-base font-semibold leading-[22px] disabled:opacity-40";

export const cancelInvitationButtonClass = "h-[38px] w-[88px] rounded-lg bg-[#ffebee] text-base font-semibold leading-[22px] text-[#ee2f3f] disabled:opacity-40";

export function TeamRequestsBanner({ invitations, requests, invite }: { invitations: number; requests: number; invite?: ReactNode }) {
  const mixed = invitations > 0 && requests > 0;
  return <div className="flex min-h-[112px] items-center gap-4 rounded-2xl bg-grayscale-50 p-6"><Image src={mixed ? "/icon/24dp/check_circle.svg" : requests ? "/icon/figma/shakehand.png" : "/icon/figma/hourglass.png"} width={64} height={64} alt="" /><div><p className="flex flex-wrap items-center gap-2 text-lg font-bold leading-[25px]">{mixed ? "보낸 초대와 들어온 신청을 한곳에 모아뒀어요!" : requests ? "우리 팀 합류를 원하는 팀원이 있어요!" : "초대한 팀원이 수락을 기다리고 있어요!"}<span className="text-primary-400">{invitations + requests}명</span></p><p className="mt-2 text-base font-medium leading-[22px] text-grayscale-600">{mixed ? "내가 초대한 팀원과 우리 팀에 들어온 신청이에요." : requests ? "신청 정보를 확인하고 승인해 팀원으로 맞아 주세요." : "상대가 이메일을 확인하고 수락하면 팀원으로 합류해요."}</p></div>{invite && <div className="ml-auto shrink-0">{invite}</div>}</div>;
}
export function TeamRequestsEmpty({ invite }: { invite?: ReactNode }) {
  return <div className="mx-auto flex min-h-[766px] max-w-[369px] flex-col items-center pt-[232px] text-center"><Image src="/icon/figma/letter.png" width={80} height={80} alt="" /><h2 className="mt-4 w-full text-xl font-bold leading-7">아직 대기 중인 초대한 팀원이나<br />합류 신청이 없어요.</h2><p className="mt-2 w-full text-base font-medium leading-[22px] text-grayscale-600">새로운 팀원을 초대하고<br />함께 일을 시작해 보세요.</p>{invite && <div className="mt-[50px]">{invite}</div>}</div>;
}
