import React from "react";
import { cents, fmt } from "@/services/agriPayments";

const COLORS = ["bg-emerald-600", "bg-lime-500", "bg-teal-500", "bg-amber-500", "bg-sky-500"];

/** شريط "أرض" الميزانية: كل محصول ياخد حصته والزيادة تظهر بالأحمر */
export default function BudgetMeter({ budget, items }: { budget: number; items: { label: string; value: number }[] }) {
    const used = items.reduce((s, i) => s + cents(i.value), 0) / 100;
    const diff = (cents(budget) - cents(used)) / 100;
    const scale = Math.max(budget, used) || 1;

    return (
        <div className="space-y-2" aria-live="polite">
            <div className="flex flex-wrap items-end justify-between gap-2">
                <p className="text-sm text-muted-foreground">مستخدم <b className="tabular-nums text-foreground">{fmt(used)}</b> من <b className="tabular-nums text-foreground">{fmt(budget)}</b></p>
                <p className={`text-xl font-extrabold tabular-nums ${diff < 0 ? "text-destructive" : "text-emerald-700 dark:text-emerald-300"}`}>
                    {budget <= 0 ? "اكتب الميزانية" : diff < 0 ? `زيادة ${fmt(-diff)}` : `فاضل ${fmt(diff)}`}
                </p>
            </div>
            <div className="relative flex h-3 overflow-hidden rounded-full bg-muted">
                {items.map((item, i) => (
                    <div key={i} title={`${item.label}: ${fmt(item.value)}`} className={`${COLORS[i % COLORS.length]} border-e-2 border-background transition-all`} style={{ width: `${(item.value / scale) * 100}%` }} />
                ))}
                {diff < 0 && budget > 0 && <div className="absolute inset-y-0 end-0 bg-destructive/80" style={{ width: `${(-diff / scale) * 100}%` }} />}
            </div>
            {items.some((i) => i.value > 0) && (
                <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
                    {items.map((item, i) => item.value > 0 && (
                        <li key={i} className="flex items-center gap-1.5">
                            <span className={`h-2 w-2 rounded-full ${COLORS[i % COLORS.length]}`} />
                            {item.label} <b className="tabular-nums">{fmt(item.value)}</b>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}