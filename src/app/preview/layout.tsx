import { PreviewBadge } from "@/features/reference-preview/preview-badge";
import { PreviewProvider } from "@/features/reference-preview/preview-provider";
import { readReferenceAlerts, readReferenceProfile } from "@/data/reference-preview/reader";
export const metadata = { title: "Figma 화면 미리보기", robots: { index: false, follow: false } };
export default function PreviewLayout({ children }: { children: React.ReactNode }) {
  return <PreviewProvider initialProfile={readReferenceProfile()} initialAlerts={readReferenceAlerts()}>{children}<PreviewBadge /></PreviewProvider>;
}
