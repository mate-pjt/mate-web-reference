export type AccountNotificationType =
  | "COMPANY_MEMBERSHIP_REQUEST_RECEIVED"
  | "COMPANY_MEMBERSHIP_REQUEST_APPROVED"
  | "COMPANY_MEMBERSHIP_REQUEST_REJECTED"
  | "COMPANY_MEMBERSHIP_INVITATION_RECEIVED";

export type AccountNotificationResponse = {
  readonly notificationId: number;
  readonly type: AccountNotificationType;
  readonly resourceId: number;
  readonly createdAt: string;
  readonly readAt: string | null;
};

export type AccountNotificationPageResponse = {
  readonly content: readonly AccountNotificationResponse[];
  readonly page: number;
  readonly size: number;
  readonly totalElements: number;
  readonly totalPages: number;
  readonly unreadCount: number;
};
