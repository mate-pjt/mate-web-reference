import Image from "next/image";

import type {
  AccountNotificationResponse,
  AccountNotificationType,
} from "@/data/notifications/api-types";

type AlarmListItemProps = {
  readonly notification: AccountNotificationResponse;
  readonly index: number;
  readonly pending: boolean;
  readonly onRead: (notificationId: number) => void;
};

const contentByType: Readonly<Record<AccountNotificationType, { readonly label: string; readonly lines: readonly string[] }>> = {
  COMPANY_MEMBERSHIP_REQUEST_RECEIVED: {
    label: "회사 소속 신청",
    lines: ["새 회사 소속 신청이 도착했습니다.", "팀 관리의 소속 신청 탭에서 확인해 주세요."],
  },
  COMPANY_MEMBERSHIP_REQUEST_APPROVED: {
    label: "회사 소속 신청",
    lines: ["회사 소속 신청이 승인되었습니다.", "이제 회사 팀원 기능을 이용할 수 있어요."],
  },
  COMPANY_MEMBERSHIP_REQUEST_REJECTED: {
    label: "회사 소속 신청",
    lines: ["회사 소속 신청이 거절되었습니다.", "회사 찾기에서 신청 상태를 확인해 주세요."],
  },
  COMPANY_MEMBERSHIP_INVITATION_RECEIVED: {
    label: "회사 초대",
    lines: ["새 회사 초대가 도착했습니다.", "초대 이메일에서 회사와 권한을 확인해 주세요."],
  },
};

export function AlarmListItem({ notification, index, onRead, pending }: AlarmListItemProps) {
  const content = contentByType[notification.type];
  const alternatingSurface = index % 2 === 0 ? "bg-grayscale-50" : "bg-basic-white";
  const unread = notification.readAt === null;

  return (
    <button
      aria-busy={pending}
      className={`w-full rounded-2xl p-4 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${alternatingSurface}`}
      disabled={pending}
      onClick={() => {
        if (unread) onRead(notification.notificationId);
      }}
      type="button"
    >
      <span className="sr-only">{unread ? "미확인 소식" : "확인한 소식"}</span>
      <div className="flex min-h-24 min-w-0 items-stretch gap-2">
        <div className="flex min-w-0 flex-1 flex-col justify-center py-1.5">
          <div className="flex min-w-0 items-start gap-2">
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-1">
                <div className="flex items-center gap-2">
                  <Image alt="" aria-hidden className="size-8" height={32} src="/icon/24dp/company.svg" width={32} />
                  <h2 className="type-heading-9 text-grayscale-800">{content.label}</h2>
                </div>
                <time className="type-body-3 shrink-0 text-grayscale-600" dateTime={notification.createdAt}>
                  {formatDate(notification.createdAt)}
                </time>
              </div>
              <p className="type-body-3 text-grayscale-600">
                {content.lines.map((line) => <span className="block" key={line}>{line}</span>)}
              </p>
            </div>
            <span className="flex h-full w-4 shrink-0 items-start" aria-hidden>
              {unread ? <Image className="size-4" src="/icon/24dp/state.svg" alt="" width={16} height={16} /> : null}
            </span>
          </div>
        </div>
      </div>
    </button>
  );
}

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : new Intl.DateTimeFormat("ko-KR", { dateStyle: "medium", timeStyle: "short" }).format(date);
}
