import inventory from "./figma-inventory.json";
import visualAudit from "./figma-visual-audit.json";

export const figmaInventory = inventory;
export const figmaFrames = inventory.categories.flatMap(category => category.screens.map(screen => ({ ...screen, category: category.category, categoryName: category.name })));
export type FigmaFrame = typeof figmaFrames[number];
export const notificationFrames = ["2304:29131", "2304:89716", "2304:88975", "2304:89462", "2305:29539", "2304:89973", "2853:109292", "2855:111421", "2855:112837", "2855:113245", "2855:113653"];
export const notificationPopoverFrames = notificationFrames.slice(6);

// A frame is registered only when its own initial state can be opened directly.
// Registration is separate from visual verification; route existence is not proof of parity.
export const qnaFrames = ["2314:31201", "2314:90163"];
export const newsFrames = ["3111:131425", "3111:131858", "3111:132005", "3111:132163"];
export const settingsFrames = figmaFrames.filter(frame => frame.category === "09").map(frame => frame.id);
export const bidListFrames = figmaFrames.filter(frame => frame.category === "01").map(frame => frame.id);
export const bidAlertFrames = figmaFrames.filter(frame => frame.category === "08").map(frame => frame.id);
export const profileFrames = figmaFrames.filter(frame => frame.category === "04").map(frame => frame.id);
export const onboardingFrames = figmaFrames.filter(frame => ["03", "13"].includes(frame.category)).map(frame => frame.id);
export const documentFrames = figmaFrames.filter(frame => frame.category === "05").map(frame => frame.id);
export const teamFrames = figmaFrames.filter(frame => frame.category === "06").map(frame => frame.id);
export const mergeFrames = figmaFrames.filter(frame => frame.category === "07").map(frame => frame.id);
export const bidDetailFrames = figmaFrames.filter(frame => frame.category === "02").map(frame => frame.id);
const mailFrames = figmaFrames.filter(frame => frame.category === "15").map(frame => frame.id);
export const implementedFrames = new Set([...mailFrames,...bidDetailFrames,...mergeFrames,...teamFrames,...documentFrames,...onboardingFrames,"2016:57355", "2045:59107", ...profileFrames, ...bidAlertFrames, ...bidListFrames, ...notificationFrames, ...qnaFrames, ...newsFrames, ...settingsFrames, "3134:64574"]);
export const comparedFrames = new Set<string>(visualAudit.comparedFrameIds);
export const visuallyReviewedFrames = new Set<string>(visualAudit.reviewedFrameIds);
export const figmaVisualAudit = visualAudit;
export function framePath(id: string) { return `/preview/frames/${id.replace(":", "-")}`; }
export function frameIdFromPath(path: string) { return path.startsWith("/preview/frames/") ? path.split("/").at(-1)?.replace("-", ":") : undefined; }
export function findFigmaFrame(id: string) { return figmaFrames.find(frame => frame.id === id); }
