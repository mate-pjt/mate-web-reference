import Image from "../ui/figma-image";

import type {
  AccountNotificationResponse,
  AccountNotificationType,
} from "@/data/notifications/api-types";

type AlarmListItemProps = {
  readonly notification: AccountNotificationResponse;
  readonly index: number;
  readonly pending: boolean;
  readonly onRead: (notificationId: number) => void;
  readonly editing?: boolean;
  readonly striped?: boolean;
  readonly selected?: boolean;
  readonly onSelect?: () => void;
};

type AlarmContent = {
  readonly label: string;
  readonly lines: readonly string[];
};

const contentByType: Readonly<Partial<Record<AccountNotificationType, AlarmContent>>> = {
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

export function AlarmListItem({ notification, index, onRead, pending, editing = false, striped = true, selected = false, onSelect }: AlarmListItemProps) {
  const content = resolveAlarmContent(notification);
  const unread = notification.readAt === null;
  const body = content.lines.join("\n");
  const displayedBody = editing && notification.type.startsWith("BID_NOTICE_") ? body.replace(/^([A-Z]\d+[A-Z0-9]+-\d+)\s/, "[$1] ") : body;
  return (
    <div className={`flex min-h-32 items-center rounded-2xl p-4 ${striped && !editing && index % 2 === 0 ? "bg-grayscale-50" : "bg-white"}`}>
      {editing ? <div className="mr-4 flex w-10 shrink-0 justify-center"><button type="button" role="checkbox" disabled={pending} aria-checked={selected} aria-label={`${content.label} ${notification.notificationId} 선택`} onClick={onSelect} className="grid size-10 place-items-center rounded-full focus-visible:outline-2 focus-visible:outline-primary"><Image alt="" aria-hidden width={40} height={40} src={`/icon/24dp/${selected ? "check_circle" : "check_circle_unselected"}.svg`} /></button></div> : null}
      <button type="button" aria-busy={pending} disabled={pending} onClick={() => editing ? onSelect?.() : onRead(notification.notificationId)} className="block min-w-0 flex-1 text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary">
        <span className="sr-only">{unread ? "미확인 소식" : "확인한 소식"}</span>
        <span className="flex items-center gap-2">
          <Image alt="" aria-hidden className="size-8 shrink-0" height={32} src={`/icon/24dp/${notificationIcon(notification.type, content.label)}.svg`} width={32} />
          <span className="text-lg font-bold leading-[25px] text-grayscale-800">{content.label}</span>
          <time className="ml-auto min-w-[86px] shrink-0 text-right text-base font-medium leading-[22px] text-grayscale-600" dateTime={notification.createdAt}>{formatNotificationDate(notification.createdAt)}</time>
          <span aria-hidden className="grid size-4 shrink-0 self-start place-items-center">{!editing && unread ? <i className="size-[6.67px] rounded-full bg-primary-400" /> : null}</span>
        </span>
        <span className="mt-2 block whitespace-pre-line text-base font-medium leading-[22px] text-grayscale-600">{displayedBody}</span>
      </button>
    </div>
  );
}

export function notificationIcon(type: AccountNotificationType, title?: string): string {
  return type.startsWith("BID_NOTICE_") ? "bid_ing" : type === "ADMIN_DIRECT_NOTIFICATION" && title !== "회사 정보 관리" ? "mate" : "company";
}
export function bidNotificationPath(notification: AccountNotificationResponse): string | null {
  if (!notification.type.startsWith("BID_NOTICE_") || !notification.actionPath) return null;
  const match = /^\/(?:bid-notices|bids)\/([1-9]\d*)$/.exec(notification.actionPath);
  return match && Number.isSafeInteger(Number(match[1])) && Number(match[1]) === notification.resourceId ? `/bids/${match[1]}` : null;
}
export function notificationActionPath(notification: AccountNotificationResponse): string | null {
  return bidNotificationPath(notification) ?? companyMergeNotificationPath(notification) ?? membershipChangeNotificationPath(notification) ?? adminNotificationPath(notification);
}

/** Admin announcements may target any internal page, but never an external or encoded redirect. */
export function adminNotificationPath(notification: AccountNotificationResponse): string | null {
  if (notification.type !== "ADMIN_DIRECT_NOTIFICATION" || !notification.actionPath) return null;
  const path = notification.actionPath;
  if (path.length > 1000 || !path.startsWith("/") || path.startsWith("//") || /[\\\s\u0000-\u001f\u007f]/.test(path) || path.includes("://")) return null;
  // Match the server's recursive percent-encoding check, including %252f and %255c.
  let decoded = path;
  for (let remaining = path.length; remaining > 0; remaining--) {
    if (/%(?:2f|5c)/i.test(decoded)) return null;
    const next = decoded.replace(/%25/gi, "%");
    if (next === decoded) break;
    decoded = next;
  }
  try {
    const url = new URL(path, "https://mate.local");
    const staticRoutes = new Set(["/", "/bids", "/qna", "/news", "/alarms", "/my", "/my/alerts", "/my/company", "/my/company/edit", "/my/company-documents", "/my/documents", "/my/team", "/my/team/positions", "/my/team/requests", "/my/team/change-requests", "/my/company-merge", "/my/settings", "/my/settings/account", "/my/settings/notifications", "/my/settings/service", "/auth", "/auth/company", "/auth/company/find", "/auth/company/register", "/auth/company/register/document", "/auth/company/register/business-number", "/auth/company/invitations"]);
    const dynamicRoute = /^\/(?:bids|my\/documents|my\/team\/members|my\/team\/requests|my\/team\/change-requests|my\/company-merge)\/([1-9]\d*)$/.exec(url.pathname);
    const supported = staticRoutes.has(url.pathname) || (dynamicRoute && Number.isSafeInteger(Number(dynamicRoute[1]))) || /^\/news\/[a-zA-Z0-9_-]+$/.test(url.pathname);
    return url.origin === "https://mate.local" && supported ? `${url.pathname}${url.search}${url.hash}` : null;
  } catch { return null; }
}

/**
 * 백엔드 알림 한 건을 현재 알림 페이지가 표시할 제목과 본문으로 변환한다.
 *
 * @param notification 백엔드가 반환한 계정 알림
 * @returns 알림 목록에 표시할 제목과 줄 단위 본문
 *
 * 전용 기획 문구가 있는 소속 알림은 기존 문구를 유지한다. 그 밖의 회사 알림은 발송 당시
 * 스냅샷을 우선 사용하고, 이전 데이터처럼 스냅샷이 없으면 화면을 깨뜨리지 않는 공통 문구를 사용한다.
 */
export function resolveAlarmContent(notification: AccountNotificationResponse): AlarmContent {
  const plannedContent = contentByType[notification.type];
  if (plannedContent) return plannedContent;

  return {
    label: notification.title ?? "메이트 소식",
    lines: notification.body
      ? [notification.body]
      : ["새로운 소식이 있습니다.", "알림의 안내를 확인해 주세요."],
  };
}

export function formatNotificationDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  return ["year", "month", "day"].map(type => parts.find(part => part.type === type)?.value).join(".");
}

export function companyMergeNotificationPath(notification: AccountNotificationResponse): string | null {
  if (!notification.type.startsWith("COMPANY_MERGE_") || !notification.actionPath) return null;
  const match = /^\/my\/company-merge\/([1-9]\d*)\?companyId=([1-9]\d*)$/.exec(notification.actionPath);
  return match && Number.isSafeInteger(Number(match[1])) && Number.isSafeInteger(Number(match[2])) && Number(match[1]) === notification.resourceId ? notification.actionPath : null;
}

export function membershipChangeNotificationPath(notification: AccountNotificationResponse): string | null {
  if (notification.type !== "COMPANY_MEMBERSHIP_CHANGE_REQUEST_RECEIVED" || !notification.actionPath) return null;
  const match = /^\/my\/team\/change-requests\/([1-9]\d*)$/.exec(notification.actionPath);
  return match && Number.isSafeInteger(Number(match[1])) && Number(match[1]) === notification.resourceId ? notification.actionPath : null;
}
