"use client";
import type { ComponentProps } from "react";
import type { CompanyMergePreview } from "@/features/company-merge/company-merge-preview";
import { FigmaMerge } from "./figma-merge";
export function PreviewMerge({ frameId }: ComponentProps<typeof CompanyMergePreview> & { frameId?: string }) { return <FigmaMerge key={frameId} frameId={frameId} />; }
