import Image from "@/components/ui/figma-image";

type AlarmEmptyProps = {
  focusRef?: React.Ref<HTMLElement>;
};

export function AlarmEmpty({ focusRef }: AlarmEmptyProps) {
  return (
    <section
      aria-labelledby="alarm-empty-title"
      className="grid min-h-[calc(100dvh-56px)] flex-1 place-items-center px-4 focus:outline-none sm:px-6"
      ref={focusRef}
      tabIndex={-1}
    >
      <div className="flex w-full max-w-[369px] flex-col items-center gap-4 text-center min-[1600px]:relative min-[1600px]:-left-[0.5px]">
        <Image
          alt="소식을 기다리는 사장님"
          className="size-20"
          height={80}
          priority
          unoptimized
          src="/icon/figma/notification-empty.png"
          width={80}
        />
        <div className="flex w-full flex-col gap-2">
          <h1 id="alarm-empty-title" className="text-xl font-bold leading-[1.4] text-grayscale-800">
            사장님! 아직 소식이 오지 않았어요!
          </h1>
          <p className="text-base font-medium leading-[22px] text-grayscale-600">
            메이트의 소식, 입찰 알림이 오면
            <br />
            사장님에게 소식을 바로 알려드릴게요!
          </p>
        </div>
      </div>
    </section>
  );
}
