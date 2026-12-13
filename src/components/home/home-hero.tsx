import Image from "@/components/ui/figma-image";
import { HomeAuthCta } from "./home-auth-cta";
export function HomeHero({ preview = false, spacedDescription = true }: { preview?: boolean; spacedDescription?: boolean }) {
  return <section className="relative min-[830px]:h-[1024px] text-center max-sm:break-keep bg-[url('/images/home/home-hero-gradient.png')] bg-[length:1920px_1080px] bg-[position:center_-56px] bg-no-repeat">
    <div className="relative mx-auto flex w-full max-w-[830px] flex-col items-center pt-[100px] min-[1200px]:translate-x-[9px]">
      <h1 className="text-[clamp(24px,7vw,40px)] font-bold leading-[1.4] max-sm:px-4 text-[#212529]">새로운 입찰의 시작,<br />메이트와 함께 나에게 딱 맞는<br />공고를 찾아볼까요?</h1>
      <p className="mt-4 text-2xl font-medium leading-[34px] max-sm:px-5 max-sm:text-balance max-sm:text-lg text-grayscale-600">{spacedDescription ? "나에게 딱 맞는 공고들만 골라서 가장 먼저 보여드릴게요." : "나에게 딱 맞는 공고들만 골라서가장 먼저 보여드릴게요."}</p>
      <div className="mt-[50px]"><HomeAuthCta preview={preview} /></div>
      <Image alt="입찰공고를 탐색하는 메이트 사용자 일러스트" src="/images/home/hero-illustration-original.png" width={830} height={539} priority unoptimized className="h-auto w-full" />
    </div>
  </section>;
}
