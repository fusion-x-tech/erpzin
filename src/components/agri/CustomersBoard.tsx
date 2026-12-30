import React, { useEffect, useMemo, useRef, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useReactToPrint } from "react-to-print";
import { toast } from "sonner";
import { ChevronDown, ChevronLeft, ChevronRight, FileSpreadsheet, Printer, RotateCcw, Search, Users, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import api from "@/lib/api";
import { agriService, apiErrorMessage } from "@/services/AgriService";
import { fmt, num, today } from "@/services/agriPayments";
import { FILTERS, matches, monthName, monthStatus, shiftMonth, SORTS, type CustomerRow, type FilterKey, type SortKey } from "./customerBoard";
import { EXACT, Figures, Letterhead, pageFooter, PrintTable, Sheet } from "./printKit";
import { useCompany, usePrintSettings } from "./printSettings";
import { Empty, inputClass, Meter, selectClass } from "./shared";

const PAGE = 50;
const TONE = {
    good: "bg-[#EAF3ED] text-[#1F6B43] dark:bg-emerald-950/60 dark:text-emerald-200",
    bad: "bg-[#FBECE8] text-[#A23A22] dark:bg-red-950/50 dark:text-red-200",
    wait: "bg-[#FBF3DF] text-[#80590A] dark:bg-amber-950/50 dark:text-amber-200",
    none: "bg-muted text-muted-foreground",
};
const sumOf = (rows: CustomerRow[], pick: (r: CustomerRow) => number) => rows.reduce((s, r) => s + pick(r), 0);
const iconButton = "grid h-11 w-11 place-items-center rounded-xl transition-colors hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white";

/**
 * مين عليه إيه في شهر معين. نفس اللوحة في صفحة العملاء وفي التقارير
 * renderActions: أزرار الصف (تحصيل، تعديل...) لو الشاشة محتاجاها
 */
export default function CustomersBoard({ onOpen, renderActions, action }: {
    onOpen: (row: CustomerRow) => void; renderActions?: (row: CustomerRow, month: string) => React.ReactNode; action?: React.ReactNode;
}) {
    const current = today().slice(0, 7);
    const [month, setMonth] = useState(current);
    const [filter, setFilter] = useState<FilterKey>("all");
    const [search, setSearch] = useState("");
    const [location, setLocation] = useState("");
    const [rep, setRep] = useState("");
    const [minimum, setMinimum] = useState("");
    const [sort, setSort] = useState<SortKey>("month");
    const [limit, setLimit] = useState(PAGE);
    const company = useCompany();
    const [print] = usePrintSettings();

    const query = useQuery({ queryKey: ["agri-customers", month], queryFn: () => agriService.getCustomerBoard(month), placeholderData: keepPreviousData });
    const locations = useQuery({ queryKey: ["agri-locations"], queryFn: () => agriService.getLocations() }).data ?? [];
    const reps: any[] = useQuery({ queryKey: ["agri-reps"], queryFn: async () => (await api.post("/sales-representative/index", { page: 1, per_page: 200 })).data?.data ?? [] }).data ?? [];

    // البحث والأرض والمندوب بيغيروا أرقام الشريط والفلاتر كلها، والفلتر السريع بيختار منهم
    const pool = useMemo(() => (query.data?.customers ?? []).filter((r) =>
        (!search.trim() || matches(r, search.trim()))
        && (!location || r.location_ids.includes(Number(location)))
        && (!rep || r.representative_ids.includes(Number(rep)))
        && (!num(minimum) || r.remaining >= num(minimum))), [query.data, search, location, rep, minimum]);
    const groups = useMemo(() => Object.fromEntries(Object.entries(FILTERS).map(([k, f]) => [k, pool.filter(f.test)])) as Record<FilterKey, CustomerRow[]>, [pool]);
    const rows = useMemo(() => [...groups[filter]].sort(SORTS[sort].by), [groups, filter, sort]);
    useEffect(() => { setLimit(PAGE); }, [month, filter, search, location, rep, minimum, sort]);

    const due = sumOf(pool, (r) => r.month_amount);
    const paid = sumOf(pool, (r) => r.month_paid);
    const left = sumOf(pool, (r) => r.month_remaining);
    const late = sumOf(pool, (r) => r.overdue_before);
    const narrowed = Boolean(search || location || rep || minimum || filter !== "all");
    const clear = () => { setSearch(""); setLocation(""); setRep(""); setMinimum(""); setFilter("all"); };
    const title = `${FILTERS[filter].label}، ${monthName(month)}`;

    const printRef = useRef<HTMLDivElement>(null);
    const [printing, setPrinting] = useState(false);
    const run = useReactToPrint({
        contentRef: printRef, documentTitle: `كشف العملاء ${month}`, onAfterPrint: () => setPrinting(false),
        pageStyle: `@page { size: A4 landscape; margin: 10mm 10mm 14mm; ${pageFooter(`كشف العملاء ${month}`)} } ${EXACT}`,
    });
    const runRef = useRef(run);
    runRef.current = run;
    useEffect(() => { if (printing) runRef.current(); }, [printing]);

    const exportExcel = async () => {
        try {
            const XLSX = await import("xlsx");
            const sheet = XLSX.utils.aoa_to_sheet([
                ["العميل", "الهاتف", "العقود", "حالة الشهر", "مطلوب في الشهر", "دفع من الشهر", "باقي الشهر", "متأخر من قبل", "إجمالي المتبقي", "ليه عندنا", "أقدم قسط مفتوح"],
                ...rows.map((r) => [r.name, r.phone ?? "", r.contracts.map((c) => c.contract_number).join(" ، "), monthStatus(r).label, r.month_amount, r.month_paid, r.month_remaining, r.overdue_before, r.remaining, r.refund_due, r.oldest_due ?? ""]),
            ]);
            sheet["!cols"] = [26, 16, 30, 14, 16, 16, 16, 16, 16, 14, 16].map((wch) => ({ wch }));
            const book = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(book, sheet, month);
            book.Workbook = { Views: [{ RTL: true }] };
            XLSX.writeFile(book, `customers-${month}.xlsx`);
        } catch {
            toast.error("تعذر تصدير الملف");
        }
    };

    if (query.isError && !query.data) {
        return (
            <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-destructive/10 p-4 text-sm font-semibold text-destructive">
                {apiErrorMessage(query.error, "تعذر تحميل العملاء")}<Button variant="outline" onClick={() => query.refetch()}>إعادة المحاولة</Button>
            </div>
        );
    }

    const visible = rows.slice(0, limit);
    return (
        <div dir="rtl" className="space-y-4">
            <section className="rounded-2xl bg-[#0F3D3E] p-4 text-white sm:p-5">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-3">
                    <button type="button" className={iconButton} aria-label="الشهر اللي فات" onClick={() => setMonth(shiftMonth(month, -1))}><ChevronRight className="h-5 w-5" /></button>
                    <h2 aria-live="polite" className="min-w-40 text-center text-xl font-black !text-white">{monthName(month)}</h2>
                    <button type="button" className={iconButton} aria-label="الشهر الجاي" onClick={() => setMonth(shiftMonth(month, 1))}><ChevronLeft className="h-5 w-5" /></button>
                    <input type="month" aria-label="اختار شهر" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} className="h-10 rounded-xl border border-white/25 bg-transparent px-3 text-sm text-white [color-scheme:dark] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white" />
                    {month !== current && <button type="button" onClick={() => setMonth(current)} className="h-10 rounded-xl bg-white/15 px-4 text-sm font-bold hover:bg-white/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white">الشهر الحالي</button>}
                    <div className="ms-auto flex gap-1">
                        <button type="button" disabled={!rows.length} onClick={exportExcel} className="flex h-10 items-center gap-2 rounded-xl px-3 text-sm font-semibold hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:opacity-50"><FileSpreadsheet className="h-4 w-4" />Excel</button>
                        <button type="button" disabled={!rows.length} onClick={() => { setPrinting(false); setTimeout(() => setPrinting(true)); }} className="flex h-10 items-center gap-2 rounded-xl px-3 text-sm font-semibold hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:opacity-50"><Printer className="h-4 w-4" />طباعة الكشف</button>
                    </div>
                </div>
                <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-4 lg:grid-cols-4">
                    {([["المطلوب في الشهر", due], ["اتدفع منه", paid], ["لسه باقي", left], ["متأخر من شهور قبل كده", late]] as const).map(([k, v], i) => (
                        <div key={k}><dt className="text-sm text-emerald-100">{k}</dt><dd className={`text-2xl font-black tabular-nums sm:text-3xl ${i === 2 ? "text-[#F3C35A]" : i === 3 && v > 0 ? "text-[#FFB4A2]" : ""}`}>{fmt(v)}</dd></div>
                    ))}
                </dl>
                <div className="mt-4"><Meter value={due ? (paid / due) * 100 : 0} label="نسبة تحصيل الشهر" className="h-2 !bg-white/20 [&>div]:!bg-[#E0A526]" /></div>
            </section>

            <div role="radiogroup" aria-label="فلتر العملاء" className="flex gap-2 overflow-x-auto pb-1 md:flex-wrap md:overflow-visible">
                {(Object.keys(FILTERS) as FilterKey[]).map((k) => {
                    const on = filter === k;
                    const total = sumOf(groups[k], FILTERS[k].sum);
                    return (
                        <button key={k} type="button" role="radio" aria-checked={on} onClick={() => setFilter(k)}
                            className={`min-h-14 shrink-0 rounded-xl border px-3.5 py-1.5 text-start transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${on ? "border-[#174C3C] bg-[#174C3C] text-white" : groups[k].length ? "bg-card hover:border-[#174C3C]/50" : "bg-card text-muted-foreground"}`}>
                            <span className="flex items-center gap-2 text-sm font-bold">{FILTERS[k].label}<span className={`rounded-full px-1.5 text-xs tabular-nums ${on ? "bg-white/20" : "bg-muted text-foreground"}`}>{groups[k].length}</span></span>
                            <span className={`block text-xs tabular-nums ${on ? "text-white/80" : "text-muted-foreground"}`}>{total > 0 ? fmt(total) : " "}</span>
                        </button>
                    );
                })}
            </div>

            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(14rem,1.6fr)_1fr_1fr_1fr_1fr_auto]">
                <div className="relative sm:col-span-2 lg:col-span-1">
                    <Search className="absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input aria-label="بحث" className={`${inputClass} pe-10 ps-9`} placeholder="الاسم، الهاتف، أو رقم العقد" value={search} onChange={(e) => setSearch(e.target.value)} />
                    {search && <button type="button" aria-label="مسح البحث" onClick={() => setSearch("")} className="absolute end-1 top-1 grid h-9 w-9 place-items-center rounded-lg text-muted-foreground hover:bg-muted"><X className="h-4 w-4" /></button>}
                </div>
                <select aria-label="الأرض" className={selectClass} value={location} onChange={(e) => setLocation(e.target.value)}>
                    <option value="">كل الأراضي</option>{locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                </select>
                <select aria-label="المندوب" className={selectClass} value={rep} onChange={(e) => setRep(e.target.value)}>
                    <option value="">كل المناديب</option>{reps.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                </select>
                <Input aria-label="المتبقي من" type="number" min={0} inputMode="decimal" className={inputClass} placeholder="المتبقي من..." value={minimum} onChange={(e) => setMinimum(e.target.value)} />
                <select aria-label="الترتيب" className={selectClass} value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
                    {(Object.keys(SORTS) as SortKey[]).map((k) => <option key={k} value={k}>{SORTS[k].label}</option>)}
                </select>
                {action}
            </div>

            {!query.data ? (
                <div className="space-y-2" aria-label="جاري التحميل">{Array.from({ length: 6 }, (_, i) => <div key={i} className="h-16 animate-pulse rounded-2xl bg-muted motion-reduce:animate-none" />)}</div>
            ) : !rows.length ? (
                <Empty icon={Users} title={narrowed ? "مفيش عملاء بالفلتر ده" : "لسه مفيش عملاء"} text={narrowed ? `جرّب شهر تاني أو شيل الفلاتر.` : "ضيف أول عميل وبعدها اعمله عقد."}
                    action={narrowed ? <Button variant="outline" className="rounded-xl" onClick={clear}><RotateCcw className="me-2 h-4 w-4" />شيل الفلاتر</Button> : action} />
            ) : (
                <div className={`overflow-hidden rounded-2xl border bg-card transition-opacity ${query.isPlaceholderData ? "opacity-60" : ""}`}>
                    <div className="flex items-center justify-between gap-3 border-b px-4 py-2.5 text-sm">
                        <p className="font-bold">{title} <span className="font-normal text-muted-foreground">({rows.length})</span></p>
                        {narrowed && <button type="button" onClick={clear} className="flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-muted-foreground hover:bg-muted"><RotateCcw className="h-3.5 w-3.5" />شيل الفلاتر</button>}
                    </div>
                    <ul className="divide-y">
                        {visible.map((r) => {
                            const status = monthStatus(r);
                            return (
                                <li key={r.id} className="grid grid-cols-3 items-center gap-x-3 gap-y-3 px-4 py-3 hover:bg-muted/40 md:gap-x-4 md:grid-cols-[minmax(12rem,1.5fr)_7.5rem_1.2fr_1fr_1fr_auto]">
                                    <button type="button" onClick={() => onOpen(r)} className="col-span-2 flex min-w-0 items-center gap-3 rounded-lg text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 md:col-span-1">
                                        <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#EAF3ED] text-lg font-black text-[#174C3C] dark:bg-emerald-950 dark:text-emerald-200">{r.name.trim().charAt(0)}</span>
                                        <span className="min-w-0">
                                            <span className="block truncate font-bold hover:underline">{r.name}</span>
                                            <span className="block truncate text-xs text-muted-foreground"><bdi dir="ltr">{r.phone || "من غير رقم"}</bdi>{r.contracts.length > 0 && `، ${r.contracts.length === 1 ? "عقد واحد" : `${r.contracts.length} عقود`}`}</span>
                                        </span>
                                    </button>
                                    <span className={`w-fit justify-self-end rounded-full px-3 py-1 text-xs font-bold md:justify-self-start ${TONE[status.tone]}`}>{status.label}</span>
                                    <div className="min-w-0 text-sm">
                                        <p className="text-xs text-muted-foreground">قسط الشهر</p>
                                        <p className="font-bold tabular-nums">{r.month_amount ? fmt(r.month_amount) : "—"}{r.month_paid > 0 && r.month_remaining > 0 && <span className="ms-1.5 text-xs font-normal text-muted-foreground">باقي منه {fmt(r.month_remaining)}</span>}</p>
                                    </div>
                                    <div className="text-sm">
                                        <p className="text-xs text-muted-foreground">متأخر من قبل</p>
                                        <p className={`font-bold tabular-nums ${r.overdue_before > 0 ? "text-[#A23A22] dark:text-red-300" : ""}`}>{r.overdue_before > 0 ? fmt(r.overdue_before) : "—"}</p>
                                    </div>
                                    <div className="text-sm">
                                        <p className="text-xs text-muted-foreground">{r.refund_due > 0 ? "ليه عندنا" : "إجمالي المتبقي"}</p>
                                        <p className={`font-bold tabular-nums ${r.refund_due > 0 ? "text-[#9A3B26] dark:text-[#E9A08D]" : ""}`}>{r.refund_due > 0 ? fmt(r.refund_due) : r.remaining > 0 ? fmt(r.remaining) : "—"}</p>
                                        {r.ends_this_month && <p className="text-xs font-semibold text-[#80590A] dark:text-amber-300">آخر قسط الشهر ده</p>}
                                    </div>
                                    <div className="col-span-3 flex items-center justify-end gap-1 md:col-span-1 [&:empty]:hidden">{renderActions?.(r, month)}</div>
                                </li>
                            );
                        })}
                    </ul>
                    {visible.length < rows.length && (
                        <button type="button" onClick={() => setLimit(limit + PAGE)} className="flex h-12 w-full items-center justify-center gap-2 border-t text-sm font-semibold hover:bg-muted"><ChevronDown className="h-4 w-4" />عرض المزيد ({rows.length - visible.length})</button>
                    )}
                </div>
            )}

            <div className="hidden">
                <div ref={printRef}>
                    {printing && (
                        <Sheet ink={print.ink} fontSize="11.5px" className="space-y-[1.3em]">
                            <Letterhead company={company} aside={<p>طُبع في <b className="tabular-nums text-[#17211C]">{today()}</b></p>} />
                            <h1 className="text-center text-[1.6em] font-extrabold !text-[color:var(--ink)]">كشف العملاء: {title}</h1>
                            <Figures items={[["عدد العملاء", rows.length], ["مطلوب في الشهر", sumOf(rows, (r) => r.month_amount)], ["دفعوا", sumOf(rows, (r) => r.month_paid)], ["باقي الشهر", sumOf(rows, (r) => r.month_remaining)], ["متأخر من قبل", sumOf(rows, (r) => r.overdue_before)]]
                                .map(([label, v], i) => ({ label: String(label), value: fmt(v), strong: i === 3 }))} />
                            <PrintTable money={[4, 5, 6, 7, 8]} head={["#", "العميل", "الهاتف", "حالة الشهر", "مطلوب", "دفع", "باقي الشهر", "متأخر من قبل", "إجمالي المتبقي"]}
                                rows={rows.map((r, i) => [i + 1, r.name, r.phone && <bdi dir="ltr">{r.phone}</bdi>, monthStatus(r).label, fmt(r.month_amount), fmt(r.month_paid), fmt(r.month_remaining), fmt(r.overdue_before), fmt(r.remaining)])}
                                foot={["", "الإجمالي", "", "", ...[(r: CustomerRow) => r.month_amount, (r: CustomerRow) => r.month_paid, (r: CustomerRow) => r.month_remaining, (r: CustomerRow) => r.overdue_before, (r: CustomerRow) => r.remaining].map((f) => fmt(sumOf(rows, f)))]} />
                        </Sheet>
                    )}
                </div>
            </div>
        </div>
    );
}
