import Image from "@/components/ui/figma-image";
import Link from "@/components/ui/fixture-link";

export const notificationPopoverClass = "absolute left-4 top-full z-40 flex h-[711px] max-h-[calc(100dvh-100%-16px)] w-[480px] max-w-[calc(100vw-32px)] flex-col overflow-y-auto rounded-2xl bg-white p-4 shadow-[0_0_12px_#f1f3f5] ring-1 ring-inset ring-grayscale-200 sm:left-8 lg:left-auto lg:right-0 lg:top-[54px] lg:max-h-[calc(100dvh-100px)] lg:p-6";

export function NotificationPopoverEmpty({ signedOut, loginHref }: {
  signedOut: boolean;
  loginHref: string;
}) {
  return <div className="flex min-h-full items-center justify-center text-center">
    <div className={`relative flex w-full max-w-[369px] flex-col items-center ${signedOut ? "left-[0.5px]" : "-left-[0.5px]"}`}>
      <Image src={signedOut ? "/icon/24dp/lock.svg" : "/icon/figma/notification-empty.png"} width={80} height={80} alt="" />
      <h3 className="mt-4 w-full whitespace-pre-line text-lg font-bold leading-[25px] text-grayscale-800">
        {signedOut ? "내 회사에 딱 맞는 입찰공고,\n로그인하고 실시간 알림으로 받아보세요!" : "사장님! 아직 소식이 오지 않았어요!"}
      </h3>
      {signedOut
        ? <Link href={loginHref} className="mt-[30px] flex min-w-[169px] justify-center rounded-lg bg-primary-400 px-4 py-[13px] text-base font-semibold leading-[22px] text-white"><span className="w-[133px]">로그인하고 알림 받기</span></Link>
        : <p className="mt-2 w-full text-sm font-medium leading-5 text-grayscale-600">메이트의 소식, 입찰 알림이 오면<br />사장님에게 소식을 바로 알려드릴게요!</p>}
    </div>
  </div>;
}
