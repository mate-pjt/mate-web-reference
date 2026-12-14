export const revokedMessage = "서류가 삭제되어 미인증 상태로 바뀌었어요!";

type Deletion = { accountId: number; companyId: number; verificationRevoked: boolean; expiresAt: number };

// 상세에서 서류함으로 이동할 때만 전달한다. 새로고침이나 URL 재사용으로 삭제 성공을 표시하지 않는다.
let pending: Deletion | undefined;

export function rememberDeletion(accountId: number, companyId: number, verificationRevoked: boolean) {
  pending = { accountId, companyId, verificationRevoked, expiresAt: Date.now() + 10_000 };
}

export function takeDeletionNotice(accountId: number, companyId: number) {
  const deletion = pending;
  pending = undefined;
  if (deletion?.accountId !== accountId || deletion.companyId !== companyId || Date.now() >= deletion.expiresAt) return;
  return deletion.verificationRevoked ? revokedMessage : "서류가 삭제되었어요!";
}
