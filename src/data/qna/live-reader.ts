import type { QnaReader } from "./contracts";
import { mockQnaItems } from "@/mocks/qna";

/** Figma editorial copy for this reference frontend. API support is tracked separately. */
export const liveQnaItems = mockQnaItems;
export const liveQnaReader: QnaReader = { getQnaItems: async () => liveQnaItems };
