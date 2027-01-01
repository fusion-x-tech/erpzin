import React, { useEffect, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { today } from "@/services/agriPayments";

const MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
const WEEK = ["السبت", "الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة"];
const SHORT = ["سبت", "حد", "اتنين", "تلات", "أربع", "خميس", "جمعة"];
const ring = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5B64D]";

const pad = (n: number) => String(n).padStart(2, "0");
export const arabicDate = (date: string) => {
    const [y, m, d] = date.split("-").map(Number);
    return `${d} ${MONTHS[m - 1]} ${y}`;
};

/** اختيار تاريخ بالعربي. القيمة YYYY-MM-DD أو فاضي */
export default function DateField({ label, value, onChange, min, max, open, onOpenChange, keepFocus }: {
    label: string; value: string; onChange: (date: string) => void; min?: string; max?: string;
    open: boolean; onOpenChange: (open: boolean) => void;
    /** true لو خانة تانية فتحت بعد دي، فالتركيز مايرجعش هنا ويقفلها */
    keepFocus?: () => boolean;
}) {
    const now = today();
    const [view, setView] = useState((value || now).slice(0, 7));
    const [y, m] = view.split("-").map(Number);
    const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const blank = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 1) % 7; // الأسبوع بيبدأ السبت
    const thisYear = Number(now.slice(0, 4));
    const years = Array.from({ length: 21 }, (_, i) => thisYear - 10 + i);
    if (!years.includes(y)) years.push(y);

    const go = (year: number, month: number) => setView(new Date(Date.UTC(year, month - 1, 1)).toISOString().slice(0, 7));
    // كل فتحة بتبدأ من شهر التاريخ المختار
    useEffect(() => { if (open) setView((value || min || now).slice(0, 7)); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
    const pick = (date: string) => { onOpenChange(false); onChange(date); };
    const blocked = (date: string) => (!!min && date < min) || (!!max && date > max);

    return (
        <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-600">{label}</p>
            <div className="relative mt-1">
                <Popover open={open} onOpenChange={onOpenChange}>
                    <PopoverTrigger asChild>
                        <button type="button" aria-label={`${label}: ${value ? arabicDate(value) : "مش محدد"}`}
                            className={`flex h-11 w-full items-center gap-2 rounded-xl px-3 text-start text-sm transition-colors ${ring} ${value ? "bg-[#EAF3ED] pe-10 font-bold text-[#174C3C]" : "bg-slate-100 text-slate-600 hover:bg-slate-200/70"}`}>
                            <CalendarDays className="h-4 w-4 shrink-0" /><span className="truncate">{value ? arabicDate(value) : "اختار التاريخ"}</span>
                        </button>
                    </PopoverTrigger>
                    <PopoverContent dir="rtl" align="start" onCloseAutoFocus={(e) => { if (keepFocus?.()) e.preventDefault(); }} className="z-50 w-[19.5rem] rounded-2xl border border-slate-200 bg-white p-3 shadow-xl">
                        <div className="flex items-center gap-1">
                            <button type="button" aria-label="الشهر اللي قبله" onClick={() => go(y, m - 1)} className={`grid h-10 w-9 shrink-0 place-items-center rounded-xl text-slate-600 hover:bg-slate-100 ${ring}`}><ChevronRight className="h-5 w-5" /></button>
                            <select aria-label="الشهر" value={m} onChange={(e) => go(y, Number(e.target.value))} className={`h-10 min-w-0 flex-1 rounded-xl bg-slate-100 px-2 text-sm font-bold text-slate-900 ${ring}`}>
                                {MONTHS.map((name, i) => <option key={name} value={i + 1}>{name}</option>)}
                            </select>
                            <select aria-label="السنة" value={y} onChange={(e) => go(Number(e.target.value), m)} className={`h-10 w-[5.5rem] rounded-xl bg-slate-100 px-2 text-sm font-bold text-slate-900 ${ring}`}>
                                {years.map((year) => <option key={year} value={year}>{year}</option>)}
                            </select>
                            <button type="button" aria-label="الشهر اللي بعده" onClick={() => go(y, m + 1)} className={`grid h-10 w-9 shrink-0 place-items-center rounded-xl text-slate-600 hover:bg-slate-100 ${ring}`}><ChevronLeft className="h-5 w-5" /></button>
                        </div>
                        <div className="mt-2 grid grid-cols-7 text-center">
                            {WEEK.map((name, i) => <abbr key={name} title={name} className="py-1.5 text-[11px] font-semibold text-slate-500 no-underline">{SHORT[i]}</abbr>)}
                            {Array.from({ length: count }, (_, i) => {
                                const date = `${view}-${pad(i + 1)}`;
                                const on = date === value;
                                return (
                                    <button key={date} type="button" disabled={blocked(date)} aria-label={arabicDate(date)} aria-pressed={on} aria-current={date === now ? "date" : undefined} onClick={() => pick(date)}
                                        style={i === 0 ? { gridColumnStart: blank + 1 } : undefined}
                                        className={`h-10 rounded-xl text-sm tabular-nums transition-colors disabled:text-slate-300 ${ring} ${on ? "bg-[#174C3C] font-black text-white" : `text-slate-800 enabled:hover:bg-slate-100 ${date === now ? "font-black text-[#174C3C] ring-1 ring-inset ring-[#E5B64D]" : ""}`}`}>{i + 1}</button>
                                );
                            })}
                        </div>
                        <button type="button" disabled={blocked(now)} onClick={() => pick(now)} className={`mt-2 h-10 w-full rounded-xl bg-slate-100 text-sm font-bold text-slate-800 enabled:hover:bg-slate-200 disabled:opacity-40 ${ring}`}>النهارده</button>
                    </PopoverContent>
                </Popover>
                {value && <button type="button" aria-label={`امسح ${label}`} onClick={() => onChange("")} className={`absolute end-1 top-1 grid h-9 w-9 place-items-center rounded-lg text-[#174C3C] hover:bg-white/70 ${ring}`}><X className="h-4 w-4" /></button>}
            </div>
        </div>
    );
}