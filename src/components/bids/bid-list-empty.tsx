import Image from "@/components/ui/figma-image";

export function BidListEmpty() {
  return (
    <div className="flex min-h-[724px] flex-col items-center px-6 pt-[269px] text-center">
      <Image unoptimized loading="eager" alt="" height={80} src="/images/alarms/no-result.png" width={80} />
      <h2 className="mt-4 text-xl font-bold leading-7 text-[#343a40]">입찰공고를 찾지 못했어요!<br />필터를 바꾸거나 다시 검색해 보세요.</h2>
    </div>
  );
}
