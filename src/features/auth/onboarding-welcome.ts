import { showToast } from "@/components/ui/toast";

export function showOnboardingWelcome() {
  showToast("반가워요! 꼭 필요한 맞춤공고만 모아서 준비했어요.", { duration: 5000, bottomOffset: 44, icon: "celebration" });
}
