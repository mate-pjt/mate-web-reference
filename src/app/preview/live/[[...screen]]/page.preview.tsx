import { redirect } from "next/navigation";
import { LiveFixtureScreen } from "@/features/reference-preview/live-fixture-screen";

export default async function LiveFixturePage({ params, searchParams }: {
  params: Promise<{ screen?: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { screen } = await params;
  const parameters = await searchParams;
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(parameters)) {
    for (const entry of Array.isArray(value) ? value : value === undefined ? [] : [value]) query.append(name, entry);
  }
  // AI 성적표의 예전 주소다. 실제 화면처럼 새 주소로 보낸다.
  if (screen?.join("/") === "analysis/scorecard") redirect(`/preview/live/forecasts/scorecard?${query}`);
  const state = query.get("state") ?? "default";
  return <LiveFixtureScreen key={`${screen?.join("/")}:${state}:${query.get("replace")}:${query.get("companyId")}`} screen={screen?.join("/") ?? ""} scenario={state} query={query.toString()} />;
}
