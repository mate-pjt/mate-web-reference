import "server-only";

import type { QnaReader } from "./contracts";
import { liveQnaReader } from "./live-reader";

const qnaReader: QnaReader = liveQnaReader;

export function getQnaItems() {
  return qnaReader.getQnaItems();
}
