import { findFigmaFrame } from "./figma-coverage";

export const recentBid = {
  path: "bids/1001",
  name: "동해 북평성당 보수공사",
  agency: "강원특별자치도 동해시",
  deadline: "2026.06.04",
  estimatedPrice: 120_000_000,
} as const;

const alertBefore = ["2191:11467", "2196:17727", "2196:22237"];
const alertOn = ["2192:69778", "2196:18016", "2196:22526"];
const receiving = ["2192:70364", "2196:18305", "2196:22815"];
const receivingDialog = ["2281:86851", "2281:87140", "2281:87429"];
const releaseDialog = ["2282:26779", "2282:27068", "2282:27357"];
const released = ["2194:15952", "2196:18593", "2196:23103"];
export function detailFrameState(id: string) {
  const name = findFigmaFrame(id)?.name ?? "";
  const goods = name.includes("물품");
  const result = ["2205:19427", "2220:18627", "2220:21529", "2220:20052", "2220:20393", "2220:22083"].includes(id);
  const corrected = ["2201:18876", "2208:20632", "2210:18751", "2210:20332", "2210:20928", "2210:20628", "2220:21529", "2220:22083"].includes(id);
  const amountChanged = ["2181:69810", "2196:17440", "2196:21950"].includes(id);
  const correctionNotice = corrected && !result;
  const alert = [alertBefore, alertOn, receiving, receivingDialog, releaseDialog, released].some(ids => ids.includes(id));
  return { goods, result, corrected, correctionNotice, service: name.includes("(용역)"),
    offsetMain: ["2113:19107", "2181:10878", "2181:69353", "2191:11467"].includes(id),
    compactConditions: !correctionNotice && !(alert && name.includes("(공사)")),
    signedOut: name.includes("로그인전") || result || corrected,
    genericGreeting: id === "2181:10878",
    compactMoney: !result && (goods || amountChanged || id === "2196:17153" || alert),
    active: [...receiving, ...receivingDialog, ...releaseDialog].includes(id),
    toggle: [...alertOn, ...receivingDialog].includes(id),
    alertModal: [...alertBefore, ...alertOn, ...receivingDialog, ...releaseDialog].includes(id),
    historyModal: ["2208:20632", "2210:20928"].includes(id),
    historical: ["2210:18751", "2210:20628"].includes(id),
    expandedResult: ["2220:18627", "2220:20393"].includes(id),
    toast: receiving.includes(id) ? "공고 알림을 설정했어요!" : released.includes(id) ? "공고 알림을 해제했어요!" : "",
  };
}
