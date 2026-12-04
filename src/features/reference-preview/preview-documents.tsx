"use client";
import type { CompanyDocumentBoxItemResponse } from "@/data/company-documents/api-types";
import { FigmaDocuments } from "./figma-documents";
export function PreviewDocuments({ frameId }: { initialDocuments: CompanyDocumentBoxItemResponse[]; frameId?: string }) { return <FigmaDocuments key={frameId} frameId={frameId} />; }
