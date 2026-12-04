import type { AccountNotificationResponse } from "@/data/notifications/api-types";
export function readReferenceNotificationItems(): AccountNotificationResponse[] {
  return [
    { notificationId: 1, type: "BID_NOTICE_CORRECTED", title: "관심 공고가 정정됐어요", body: "함양 구남청사 보수공사의 변경 내용을 확인해 주세요.", actionPath: "/bids/1", resourceId: 1, createdAt: "2026-05-26T09:00:00+09:00", readAt: null },
    { notificationId: 2, type: "BID_NOTICE_DEADLINE_REMINDER", title: "입찰 마감이 얼마 남지 않았어요", body: "알림을 설정한 공고의 마감 시간을 확인해 주세요.", actionPath: "/bids/2", resourceId: 2, createdAt: "2026-05-26T09:00:00+09:00", readAt: null },
    { notificationId: 3, type: "BID_NOTICE_RESULT_COMPLETED", title: "개찰 결과가 도착했어요", body: "관심 공고의 참여업체와 결과를 확인해 보세요.", actionPath: "/bids/3", resourceId: 3, createdAt: "2026-05-26T09:00:00+09:00", readAt: null },
  ];
}
