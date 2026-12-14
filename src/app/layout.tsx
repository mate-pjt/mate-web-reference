import type { Metadata } from "next";
import localFont from "next/font/local";
import { SiteHeader } from "@/components/site-header";
import { ToastViewport } from "@/components/ui/toast";
import { AppVersionNotice } from "@/features/app-version/app-version-notice";
import { AuthSessionProvider } from "@/features/auth/session/auth-session-provider";
import { NotificationRealtimeProvider } from "@/features/notifications/notification-realtime-provider";
import { shareImage } from "@/lib/metadata";
import { siteConfig } from "@/lib/site";
import "./globals.css";

const pretendard = localFont({
  src: "../assets/fonts/PretendardVariable.woff2",
  variable: "--font-pretendard",
  weight: "45 920",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.url),
  applicationName: siteConfig.name,
  title: {
    default: siteConfig.name,
    template: `%s | ${siteConfig.name}`,
  },
  description: siteConfig.description,
  openGraph: {
    title: siteConfig.name,
    description: siteConfig.description,
    url: "/",
    siteName: siteConfig.name,
    images: [shareImage],
    locale: "ko_KR",
    type: "website",
  },
  robots: {
    index: true,
    follow: true,
  },
  formatDetection: {
    telephone: false,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="ko"
      className={pretendard.variable}
    >
      <body className="flex min-h-dvh flex-col bg-background text-foreground antialiased">
        {/* 로그인 정보를 쓰지 않으므로 인증 범위가 바뀌어도 다시 마운트되지 않게 인증 제공자 밖에 둔다. */}
        <AppVersionNotice />
        <AuthSessionProvider>
          <NotificationRealtimeProvider>
            <SiteHeader />
            <main className="flex min-h-0 flex-1 flex-col">{children}</main>
            <ToastViewport />
          </NotificationRealtimeProvider>
        </AuthSessionProvider>
      </body>
    </html>
  );
}
