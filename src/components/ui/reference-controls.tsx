import type { ButtonHTMLAttributes, ReactNode } from "react";

export function ActionButton({ tone = "primary", className = "", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: "primary" | "secondary" | "danger" }) {
  return <button type="button" {...props} className={`min-h-10 rounded-lg px-5 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${tone === "primary" ? "bg-primary-400 text-white hover:bg-primary-500" : tone === "danger" ? "bg-danger-surface text-danger hover:bg-red-100" : "border border-grayscale-200 bg-white text-grayscale-700 hover:bg-grayscale-50"} ${className}`} />;
}
export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return <label className="block"><span className="mb-2 block text-sm font-medium text-grayscale-700">{label}</span>{children}{hint ? <span className="mt-2 block text-xs text-grayscale-600">{hint}</span> : null}</label>;
}
export const fieldClass = "h-12 w-full rounded-lg border border-grayscale-200 bg-white px-3 text-sm text-grayscale-800 outline-none focus:border-primary-400 disabled:bg-grayscale-50 disabled:text-grayscale-500";
export function Switch({ label, description, checked, onChange, disabled = false, wide = false }: { label: string; description?: string; checked: boolean; onChange: (value: boolean) => void; disabled?: boolean; wide?: boolean }) {
  return <button type="button" role="switch" aria-label={label} aria-description={description} title={description} aria-checked={checked} disabled={disabled} onClick={() => onChange(!checked)} className={`relative h-6 ${wide ? "w-12" : "w-11"} shrink-0 rounded-full transition-colors disabled:opacity-40 ${checked ? "bg-primary-400" : "bg-grayscale-300"}`}><span className={`absolute top-0.5 block size-5 rounded-full bg-white shadow-sm transition-transform ${checked ? wide ? "translate-x-[26px]" : "translate-x-[22px]" : "translate-x-0.5"}`} /></button>;
}
