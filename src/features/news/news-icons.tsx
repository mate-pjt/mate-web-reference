import Image from "@/components/ui/figma-image";
export function NewsIcon({ kind, size = 24 }: { kind: "ALL" | "UPDATE" | "NOTICE"; size?: number }) {
  if (kind === "ALL") return <Image unoptimized loading="eager" src="/icon/24dp/mate.svg" width={size} height={size} alt="" />;
  return <Image unoptimized loading="eager" src={`/icon/figma/${kind === "UPDATE" ? "progress" : "pin"}.png`} width={size} height={size} alt="" />;
}
export function NewsTag({ type }: { type: "UPDATE" | "NOTICE" }) {
  return <span className={`inline-flex h-7 min-w-[85px] items-center gap-1 rounded-md px-2 text-sm font-semibold leading-[1.4] text-grayscale-700 ${type === "UPDATE" ? "bg-primary-100" : "bg-[#fef3f3]"}`}><NewsIcon kind={type} size={16} />{type === "UPDATE" ? "업데이트" : "공지사항"}</span>;
}
