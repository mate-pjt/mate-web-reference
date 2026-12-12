"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { compareVersions, getWebAppVersion } from "@/data/app-version/client";
import { isLiveFixturePath } from "@/data/reference-preview/live-transport";

function versionMessage(current: string, latest: string | null | undefined) {
  if (latest === undefined) return `최신 버전을 확인하고 있어요. (v${current})`;
  const difference = latest ? compareVersions(current, latest) : null;
  if (difference === null) return `최신 버전을 확인할 수 없어요. (v${current})`;
  if (difference === 0) return `최신 버전을 사용하고 있어요. (v${current})`;
  if (difference < 0) return `새 버전이 있어요. (현재 v${current})`;
  return `현재 버전은 v${current}이에요.`;
}

export function ServiceVersionInfo({ preview = false, appVersion = process.env.NEXT_PUBLIC_APP_VERSION }: {
  preview?: boolean;
  appVersion?: string;
}) {
  const showExample = isLiveFixturePath(usePathname()) || preview;
  const current = showExample ? "1.2.0" : appVersion;
  const valid = current && compareVersions(current, "0") !== null;
  const [latest, setLatest] = useState<string | null>();

  useEffect(() => {
    if (!valid || showExample) return;
    let active = true;
    getWebAppVersion()
      .then(server => { if (active) setLatest(server.latestVersion); })
      .catch(() => { if (active) setLatest(null); });
    return () => { active = false; };
  }, [valid, showExample]);

  return <span role="status" className="pl-1">
    {valid ? versionMessage(current, showExample ? current : latest) : "현재 버전을 확인할 수 없어요."}
  </span>;
}
