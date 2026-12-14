"use client";

import Image from "@/components/ui/figma-image";
import { ActionButton } from "@/components/ui/reference-controls";
import { ReferenceDialog } from "@/components/ui/reference-dialog";

/** 회사 인증 전후에 같은 갱신 방법과 편집 선택지를 보여 준다. */
export function CompanyProfileEditDialog({ onClose, onConfirm }: {
  onClose: () => void;
  onConfirm: () => void;
}) {
  return <ReferenceDialog variant="notice" icon="write" title="회사 정보를 직접 입력할까요?"
    titleClassName="text-[#343a40]!" panelClassName="[&>div:last-child]:gap-2 [&>button]:text-grayscale-700"
    onClose={onClose} footerGap={48}
    footer={<>
      <button type="button" className="bg-grayscale-50 text-grayscale-600" onClick={onConfirm}>직접 입력하기</button>
      <ActionButton onClick={onClose}>그대로 두기</ActionButton>
    </>}>
    직접 수정한 정보로 내용을 변경할까요?<br />
    [최신 정보 불러오기]를 통해 언제든<br />
    자동 연동 데이터로 갱신할 수 있어요.
  </ReferenceDialog>;
}

function RefreshBackdrop() {
  return <div aria-hidden="true" className="fixed inset-x-0 bottom-0 top-14 z-40 bg-grayscale-50" />;
}

/** Figma 3135:68996 / 3135:72113. 실제 조회가 끝날 때까지 표시한다. */
export function CompanyProfileRefreshLoading({ unverified = false }: { unverified?: boolean }) {
  return <><RefreshBackdrop /><div role="status" aria-live="polite" className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-black/30">
    <Image unoptimized loading="eager" src="/icon/figma/search-company.png" width={120} height={120} alt="" />
    <p className="w-[286px] max-w-full text-center text-xl font-bold leading-7 text-white">{unverified ? "최신정보를 불러오는중..." : "최신 정보를 불러오는중..."}</p>
  </div></>;
}

/** Figma 3135:72125. 실적 자료가 없을 때 직접 입력을 제안한다. */
export function CompanyProfilePartialDialog({ onClose, onConfirm }: {
  onClose: () => void;
  onConfirm: () => void;
}) {
  return <>
    <RefreshBackdrop />
    <ReferenceDialog variant="notice" icon="company" title="회사 정보만 먼저 불러왔어요!"
      titleClassName="text-[#343a40]!" panelClassName="[&>div:last-child]:gap-2 [&>button]:text-grayscale-700"
      onClose={onClose} footerGap={48}
      footer={<>
        <button type="button" className="bg-grayscale-50 text-grayscale-600" onClick={onClose}>다음에 하기</button>
        <ActionButton onClick={onConfirm}>직접 입력하기</ActionButton>
      </>}>
      회사정보는 잘 가져왔지만 실적은 불러올 수 없었어요.<br />
      [직접 편집] 버튼을 누르면 사장님이 실적을 수정하고<br />
      바꿀 수 있어요.
    </ReferenceDialog>
  </>;
}
