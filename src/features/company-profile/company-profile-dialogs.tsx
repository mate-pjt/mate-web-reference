"use client";

import Image from "@/components/ui/figma-image";
import { ActionButton } from "@/components/ui/reference-controls";
import { ReferenceDialog } from "@/components/ui/reference-dialog";

/** Figma 3135:69008 / 3135:72134, shared by the API and frame previews. */
export function CompanyProfileEditDialog({ unverified = false, onClose, onConfirm }: {
  unverified?: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return <ReferenceDialog variant="notice" icon="write" title="회사 정보를 직접 입력할까요?" onClose={onClose}
    footer={<><button type="button" className="bg-grayscale-50 text-grayscale-600" onClick={onConfirm}>직접 입력하기</button><ActionButton onClick={onClose}>{unverified ? "다음에 하기" : "그대로 두기"}</ActionButton></>}>
    직접 수정한 정보로 내용을 변경하시겠습니까?<br />
    [{unverified ? "최신정보 불러오기" : "최신 정보 불러오기"}]를 통해 언제든<br />
    자동 연동 데이터로 갱신할 수 있어요.
  </ReferenceDialog>;
}

/** Figma 3135:68996 / 3135:72113. Completion follows the actual request. */
export function CompanyProfileRefreshLoading({ unverified = false }: { unverified?: boolean }) {
  return <><div aria-hidden="true" className="fixed inset-x-0 bottom-0 top-14 z-40 bg-grayscale-50" /><div role="status" aria-live="polite" className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-black/30">
    <Image unoptimized loading="eager" src="/icon/figma/search-company.png" width={120} height={120} alt="" />
    <p className="text-xl font-bold leading-7 text-white">{unverified ? "최신정보를 불러오는중..." : "최신 정보를 불러오는중..."}</p>
  </div></>;
}
