import type { Metadata } from "next";
import { CompanyOnboardingStart } from "@/features/company-onboarding/company-onboarding-start";
import { noIndexRobots } from "@/lib/metadata";

export const metadata: Metadata = { title: "회사 연결", robots: noIndexRobots };
export default function CompanyOnboardingPage() { return <CompanyOnboardingStart />; }
