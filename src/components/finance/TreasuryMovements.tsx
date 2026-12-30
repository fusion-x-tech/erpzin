import React, { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import api from "@/lib/api";
import type { Movement } from "@/types/bank";

const IN = ["treasury_deposit", "bank_to_treasury"];
const OUT = ["treasury_withdraw", "treasury_to_bank"];
const TYPES: Record<string, { ar: string; en: string }> = {
    treasury_deposit: { ar: "وارد للخزنة", en: "In" }, treasury_withdraw: { ar: "صادر من الخزنة", en: "Out" },
    treasury_to_treasury: { ar: "تحويل بين خزنتين", en: "Between treasuries" }, treasury_to_bank: { ar: "تحويل لبنك", en: "To bank" }, bank_to_treasury: { ar: "تحويل من بنك", en: "From bank" },
};
const field = "h-10 w-full rounded-lg border bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const PER_PAGE = 20;

/** كل فلوس دخلت أو خرجت من الخزن، ومعاها مصدرها (تحصيل، فاتورة، سند...) */
export default function TreasuryMovements({ language, treasuries, formatAmount }: {
    language: string; treasuries: { id: number | string; name: string }[]; formatAmount: (v: string | number) => string;
}) {
    const ar = language === "ar";
    const [filters, setFilters] = useState({ treasury_id: "", type: "", date_from: "", date_to: "" });
    const [page, setPage] = useState(1);
    const set = (key: keyof typeof filters) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => { setFilters({ ...filters, [key]: e.target.value }); setPage(1); };
    const query = useQuery({
        queryKey: ["treasury-movements", filters, page], placeholderData: keepPreviousData,
        queryFn: async () => (await api.post("/treasury-movement/index", {
            filters: Object.fromEntries(Object.entries(filters).filter(([, v]) => v)), orderByDirection: "desc", perPage: PER_PAGE, page, paginate: true,
        })).data,
    });
    const rows: (Movement & { reference_label?: string | null; reference_number?: string | null })[] = query.data?.data ?? [];
    const meta = query.data?.meta ?? {};
    const totals: [string, number, string][] = [
        [ar ? "دخل" : "In", meta.in ?? 0, "text-emerald-700 dark:text-emerald-300"],
        [ar ? "خرج" : "Out", meta.out ?? 0, "text-red-700 dark:text-red-300"],
        [ar ? "الصافي" : "Net", (meta.in ?? 0) - (meta.out ?? 0), ""],
    ];

    return (
        <div className="space-y-4 rounded-2xl border bg-card p-4" dir={ar ? "rtl" : "ltr"}>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <select aria-label={ar ? "الخزنة" : "Treasury"} className={field} value={filters.treasury_id} onChange={set("treasury_id")}>
                    <option value="">{ar ? "كل الخزن" : "All treasuries"}</option>{treasuries.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
                <select aria-label={ar ? "النوع" : "Type"} className={field} value={filters.type} onChange={set("type")}>
                    <option value="">{ar ? "وارد وصادر" : "In and out"}</option>{Object.entries(TYPES).map(([k, v]) => <option key={k} value={k}>{ar ? v.ar : v.en}</option>)}
                </select>
                <Input aria-label={ar ? "من تاريخ" : "From"} type="date" value={filters.date_from} onChange={set("date_from")} />
                <Input aria-label={ar ? "إلى تاريخ" : "To"} type="date" value={filters.date_to} onChange={set("date_to")} />
            </div>
            <dl className="grid grid-cols-3 divide-x rounded-xl bg-muted/50 py-3 rtl:divide-x-reverse">
                {totals.map(([k, v, tone]) => <div key={k} className="px-4"><dt className="text-xs text-muted-foreground">{k}</dt><dd className={`text-lg font-bold tabular-nums sm:text-xl ${tone}`}>{formatAmount(v)}</dd></div>)}
            </dl>
            {query.isLoading ? <div className="space-y-2">{Array.from({ length: 5 }, (_, i) => <div key={i} className="h-14 animate-pulse rounded-xl bg-muted motion-reduce:animate-none" />)}</div>
                : query.isError || query.data?.result === "Error" ? <p role="alert" className="flex items-center justify-between rounded-xl bg-destructive/10 p-3 text-sm font-semibold text-destructive">{ar ? "تعذر تحميل الحركات." : "Could not load movements."}<Button size="sm" variant="outline" onClick={() => query.refetch()}>{ar ? "إعادة المحاولة" : "Retry"}</Button></p>
                    : !rows.length ? <p className="rounded-xl border border-dashed p-10 text-center text-sm text-muted-foreground">{ar ? "مفيش حركات بالفلتر ده." : "No movements match."}</p>
                        : (
                            <ul className={`divide-y transition-opacity ${query.isPlaceholderData ? "opacity-60" : ""}`}>
                                {rows.map((m) => {
                                    const flow = IN.includes(m.type) ? "in" : OUT.includes(m.type) ? "out" : null;
                                    const Icon = flow === "in" ? ArrowDownLeft : flow === "out" ? ArrowUpRight : ArrowLeftRight;
                                    const tone = flow === "in" ? "text-emerald-700 dark:text-emerald-300" : flow === "out" ? "text-red-700 dark:text-red-300" : "";
                                    const route = [m.from.treasury ?? m.from.bank, m.to.treasury ?? m.to.bank].filter(Boolean).join(ar ? " إلى " : " to ");
                                    return (
                                        <li key={`${m.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
                                            <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-muted ${tone}`}><Icon className="h-5 w-5" /></span>
                                            <div className="min-w-0 flex-1">
                                                <p className="font-semibold">{m.reference_label ?? (ar ? TYPES[m.type]?.ar : TYPES[m.type]?.en) ?? m.type}{m.reference_number && <bdi dir="ltr" className="ms-2 rounded bg-muted px-1.5 py-0.5 text-xs font-normal">{m.reference_number}</bdi>}</p>
                                                {m.notes && <p className="text-sm text-muted-foreground">{m.notes}</p>}
                                            </div>
                                            <div className="text-end">
                                                <p className={`text-lg font-bold tabular-nums ${tone}`}><bdi dir="ltr">{flow === "in" ? "+" : flow === "out" ? "-" : ""}{formatAmount(m.amount)}</bdi></p>
                                                <p className="text-xs text-muted-foreground">{route}، <bdi dir="ltr">{m.date}</bdi></p>
                                            </div>
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
            {meta.last_page > 1 && (
                <div className="flex items-center justify-between border-t pt-3 text-sm">
                    <span className="text-muted-foreground">{ar ? `${meta.from} - ${meta.to} من ${meta.total}` : `${meta.from}-${meta.to} of ${meta.total}`}</span>
                    <div className="flex items-center gap-2">
                        <Button variant="outline" size="icon" aria-label={ar ? "السابق" : "Previous"} disabled={page === 1} onClick={() => setPage(page - 1)}><ChevronRight className="h-4 w-4 ltr:rotate-180" /></Button>
                        <span className="tabular-nums">{page} / {meta.last_page}</span>
                        <Button variant="outline" size="icon" aria-label={ar ? "التالي" : "Next"} disabled={page >= meta.last_page} onClick={() => setPage(page + 1)}><ChevronLeft className="h-4 w-4 ltr:rotate-180" /></Button>
                    </div>
                </div>
            )}
        </div>
    );
}
