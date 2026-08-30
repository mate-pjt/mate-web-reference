export type NotificationEmailRecipientType = "SIGNUP_EMAIL" | "ALTERNATE_EMAIL";

export type NotificationEmailSettingResponse = {
  readonly signupEmail: string;
  readonly alternateEmail: string | null;
  readonly recipientType: NotificationEmailRecipientType;
  readonly recipientEmail: string;
};

export type NotificationEmailVerificationResponse = {
  readonly verificationId: string;
  readonly expiresAt: string;
  readonly resendAvailableAt: string;
};
