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
  const state = query.get("state") ?? "default";
  return <LiveFixtureScreen key={`${screen?.join("/")}:${state}:${query.get("replace")}:${query.get("companyId")}`} screen={screen?.join("/") ?? ""} scenario={state} query={query.toString()} />;
}
