"use client";
import type { CompanyRegistrationProfileResponse } from "@/data/company-onboarding/api-types";
import { FigmaOnboarding } from "./figma-onboarding";

export function PreviewOnboarding({ signup = false, frameId }: { profile: CompanyRegistrationProfileResponse; signup?: boolean; frameId?: string }) {
  return <FigmaOnboarding key={frameId ?? String(signup)} signup={signup} frameId={frameId ?? (signup ? "2306:88681" : "3162:51271")} />;
}
