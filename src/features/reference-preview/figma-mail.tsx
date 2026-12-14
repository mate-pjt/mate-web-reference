import Image from "@/components/ui/figma-image";
import Link from "@/components/ui/fixture-link";

function SignupBanner({ embedded = false }: { embedded?: boolean }) {
  return <Image unoptimized loading="eager" src={embedded ? "/images/mail/signup-body.png" : "/images/mail/signup.png"}
    width={embedded ? 705 : 704} height={90}
    alt="입찰의 경험을 바꾸는 새로운 기준, 메이트" className="h-auto w-full" />;
}

function MatchedBidsBanner({ embedded = false }: { embedded?: boolean }) {
  return <Image unoptimized loading="eager" src="/images/mail/matched-bids.png" width={652} height={133}
    alt="메이트" className={embedded ? "h-auto w-full rounded-lg" : "h-auto w-full"} />;
}

function SignupMail() {
  return <article data-mail-body="signup" className="min-w-0 w-full max-w-[705px]">
    <div className="flex items-center gap-2 font-sans text-base font-bold leading-[22px]">
      <Image unoptimized loading="eager" src="/images/mail/mate.png" width={21} height={16} alt="" />
      메이트
    </div>
    <div className="mt-4"><SignupBanner embedded /></div>
    <div className="mt-[23px] max-w-[572px]">
      <h1 className="text-2xl font-bold leading-[34px]">[메이트] 회원가입 이메일 인증</h1>
      <p className="mt-[31px]">안녕하세요!</p>
      <p className="mt-[3px]">입찰의 경험을 바꾸는 새로운 기준, 메이트 입니다.</p>
      <p className="mt-4">메이트 서비스 이용을 위한 회원가입 인증번호입니다. 아래의 인증번호 4자리를 가입 화면에 입력해 주세요.</p>
      <div className="mt-8 flex gap-1 text-2xl font-bold leading-[34px] text-black">
        {["1", "2", "3", "4"].map(digit =>
          <span className="grid h-14 w-[46px] place-items-center bg-grayscale-50" key={digit}>{digit}</span>
        )}
      </div>
      <p className="mt-2 text-[11px] leading-[15px]">*인증번호는 10분간 유효합니다.</p>
      <p className="mt-8">사업자번호 하나로 나에게 딱 맞는 공고알림을 추천하고 알림까지.<br />메이트가 사장님의 입찰에 함께하겠습니다!</p>
      <p className="mt-4">감사합니다.<br />메이트 드림.</p>
    </div>
  </article>;
}

function MatchedBidsMail() {
  return <article data-mail-body="matched-bids" className="min-w-0 w-full max-w-[652px]">
    <MatchedBidsBanner embedded />
    <h1 className="mt-6 text-2xl font-bold leading-[34px]">[메이트] 26년7월20일 나에게 딱 맞는 공고</h1>
    <p className="mt-[31px] text-grayscale-600">오늘의 매칭 공고</p>
    <p className="mt-[3px] text-base font-bold leading-[22px]">총 1개</p>
    <table aria-label="오늘의 매칭 공고" className="mt-8 w-full table-fixed text-right text-xs leading-5 text-grayscale-700 sm:text-sm">
      <colgroup>
        <col className="w-[49%] sm:w-[49.08%]" />
        <col className="w-[12%] sm:w-[12.27%]" />
        <col className="w-[18%] sm:w-[15.34%]" />
        <col />
      </colgroup>
      <thead className="text-grayscale-600">
        <tr className="h-11">
          <th scope="col"><span className="sr-only">공사명</span></th>
          <th scope="col" className="font-medium sm:pr-2">유형</th>
          <th scope="col" className="font-medium sm:pr-2">지역</th>
          <th scope="col" className="font-medium sm:pr-2">마감</th>
        </tr>
      </thead>
      <tbody>
        <tr className="h-20">
          <td className="pr-2 text-left sm:pl-2">
            <p className="truncate font-bold">대전보건대학교 혁신지원사업 학과 환경개선공사...</p>
            <p className="mt-0.5 text-xs leading-[17px] text-grayscale-600 underline">R25BK01252718-000</p>
          </td>
          <td className="sm:pr-2">공사</td>
          <td className="sm:pr-2">대전광역시</td>
          <td className="sm:pr-2">26-07-24 10:00</td>
        </tr>
      </tbody>
    </table>
    <Link href="/preview/bids" className="mt-[50px] inline-flex h-12 w-[151px] items-center justify-center rounded-xl bg-primary-400 font-sans text-base font-semibold leading-[23px] tracking-normal text-white">
      맞춤공고 확인하기
    </Link>
    <p className="mt-[100px] max-w-[572px] md:tracking-[0.6px]">이 메일은 &nbsp;메이트 자동조건(업종/지역/키워드 등)에 따라 생성되었습니다.<br />문의:&nbsp;mate123@gmail.com</p>
    <p className="mt-4 max-w-[572px] md:tracking-[0.6px]">감사합니다.<br />메이트 드림.</p>
  </article>;
}

export function FigmaMail({ frameId }: { frameId: string }) {
  if (frameId === "2672:97007") return <div data-figma-screen={frameId} className="mx-auto w-full max-w-[704px]"><SignupBanner /></div>;
  if (frameId === "2675:97912") return <div data-figma-screen={frameId} className="mx-auto w-full max-w-[652px]"><MatchedBidsBanner /></div>;
  return <div data-figma-screen={frameId} className="flex flex-1 items-start justify-center bg-white px-4 py-6 text-[13px] font-medium leading-[18px] md:tracking-[0.55px] md:[&_h1]:tracking-[1px] text-[#343a40] [font-family:Inter,var(--font-pretendard),sans-serif]">
    {frameId === "2673:97736" ? <SignupMail /> : <MatchedBidsMail />}
  </div>;
}
