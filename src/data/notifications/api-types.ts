export type AccountNotificationType =
  | "COMPANY_MEMBERSHIP_CHANGE_REQUEST_RECEIVED"
  | "COMPANY_MEMBERSHIP_REQUEST_RECEIVED"
  | "COMPANY_MEMBERSHIP_REQUEST_APPROVED"
  | "COMPANY_MEMBERSHIP_REQUEST_REJECTED"
  | "COMPANY_MEMBERSHIP_INVITATION_RECEIVED"
  | "COMPANY_MERGE_PROPOSAL_RECEIVED"
  | "COMPANY_MERGE_REVIEW_OPENED"
  | "COMPANY_MERGE_PROPOSAL_DECLINED"
  | "COMPANY_MERGE_REQUEST_RECEIVED"
  | "COMPANY_MERGE_REJECTED"
  | "COMPANY_MERGE_APPEAL_RECEIVED"
  | "COMPANY_MERGE_INQUIRY_RECEIVED"
  | "COMPANY_MERGE_CLEANUP_STARTED";

export type AccountNotificationResponse = {
  readonly notificationId: number;
  readonly type: AccountNotificationType;
  readonly resourceId: number;
  readonly title: string | null;
  readonly body: string | null;
  readonly actionPath: string | null;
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

export type AccountNotificationUnreadCountResponse = {
  readonly unreadCount: number;
};

export type AccountNotificationChangedSignal = {
  readonly type: "NOTIFICATION_CHANGED";
};
