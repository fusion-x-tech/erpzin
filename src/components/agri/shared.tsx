import React from "react";
import { Label } from "@/components/ui/label";

export const selectClass =
    "h-11 w-full min-w-0 rounded-xl border bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600";
export const inputClass = "h-11 rounded-xl";
export const primaryClass = "rounded-xl bg-[#2F7D4F] font-bold text-white hover:bg-[#256440]";

export function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: React.ReactNode }) {
    return (
        <div className="min-w-0 space-y-1.5">
            <Label className="text-xs font-semibold text-muted-foreground">{label}</Label>
            {children}
            {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
        </div>
    );
}

export function Segmented<T extends string>({ value, onChange, options, label }: {
    value: T; onChange: (v: T) => void; label: string; options: { value: T; label: React.ReactNode }[];
}) {
    return (
        <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1 rounded-xl bg-muted p-1">
            {options.map((o) => (
                <button key={o.value} type="button" role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)}
                    className={`flex-1 whitespace-nowrap rounded-lg px-4 py-2 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${value === o.value ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>
                    {o.label}
                </button>
            ))}
        </div>
    );
}

export function Chip({ children, onClick, active }: { children: React.ReactNode; onClick: () => void; active?: boolean }) {
    return (
        <button type="button" onClick={onClick} aria-pressed={active}
            className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${active ? "border-emerald-600 bg-emerald-600 text-white" : "hover:border-emerald-600 hover:text-emerald-700"}`}>
            {children}
        </button>
    );
}

export function Meter({ value, label, className = "h-2" }: { value: number; label: string; className?: string }) {
    const v = Math.max(0, Math.min(100, value || 0));
    return (
        <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v)} className={`overflow-hidden rounded-full bg-muted ${className}`}>
            <div className="h-full rounded-full bg-emerald-600 transition-[width] duration-500" style={{ width: `${v}%` }} />
        </div>
    );
}

export function Empty({ icon: Icon, title, text, action }: {
    icon: React.ComponentType<{ className?: string }>; title: string; text?: string; action?: React.ReactNode;
}) {
    return (
        <div className="flex flex-col items-center rounded-2xl border border-dashed px-4 py-12 text-center">
            <span className="mb-3 grid h-14 w-14 place-items-center rounded-2xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"><Icon className="h-7 w-7" /></span>
            <p className="font-bold">{title}</p>
            {text && <p className="mt-1 max-w-sm text-sm text-muted-foreground">{text}</p>}
            {action && <div className="mt-4">{action}</div>}
        </div>
    );
}