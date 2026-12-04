import NextImage, { type ImageProps } from "next/image";

// Use the original Figma exports for illustration icons; avoid lossy re-encoding.
const originalIcons = new Set([
  "career", "check_circle", "exclamation", "important", "company", "ceo",
  "clock_pri", "calendar_alarm", "fix", "siren", "gold_trophy", "silver_trophy",
  "bronze_trophy", "crane", "service", "purchase", "bid_ing", "write", "lock",
  "alarm_color", "warning", "mate", "search_color", "no", "setting", "bid_all",
  "alarm_none_cancel", "question_note", "question", "heart_color",
]);

export default function FigmaImage(props: ImageProps) {
  const name = typeof props.src === "string" ? /^\/icon\/24dp\/([^/]+)\.svg$/.exec(props.src)?.[1] : undefined;
  const original = name === "documents" ? "/icon/figma/documents.png" : name && originalIcons.has(name) ? `/icon/figma/original-${name}.png` : undefined;
  return <NextImage {...props} src={original ?? props.src} unoptimized={original ? true : props.unoptimized} />;
}
