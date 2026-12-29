import { redirect } from "next/navigation";

/** AI 성적표는 AI 예측 메뉴로 옮겼다. 예전 주소로 들어와도 새 화면을 연다. */
export default function MovedScorecardPage() {
  redirect("/forecasts/scorecard");
}
