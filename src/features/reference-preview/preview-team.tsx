"use client";
import type { CompanyPermissionDefinitionResponse, CompanyPositionResponse } from "@/data/company-team/api-types";
import { FigmaTeam } from "./figma-team";
export function PreviewTeam({ frameId }: { definitions: CompanyPermissionDefinitionResponse; positions: readonly CompanyPositionResponse[]; initialMembers: unknown[]; frameId?: string }) { return <FigmaTeam key={frameId} frameId={frameId} />; }
