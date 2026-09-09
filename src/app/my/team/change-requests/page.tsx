import type { Metadata } from "next";
import { MembershipChangeAccess } from "@/features/team-preview/membership-change-requests";
import { noIndexRobots } from "@/lib/metadata";
export const metadata: Metadata = { title: "구성원 변경 요청", robots: noIndexRobots };
export default function MembershipChangeRequestsPage() { return <MembershipChangeAccess />; }
