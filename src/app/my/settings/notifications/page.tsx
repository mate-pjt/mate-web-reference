import type { Metadata } from "next";

import { NotificationEmailSettings } from "@/features/notification-settings/notification-email-settings";
import { noIndexRobots } from "@/lib/metadata";

export const metadata: Metadata = {
  title: "알림 설정",
  description: "Mate 알림 수신 이메일을 관리합니다.",
  robots: noIndexRobots,
};

export default function NotificationSettingsPage() {
  return <NotificationEmailSettings />;
}
