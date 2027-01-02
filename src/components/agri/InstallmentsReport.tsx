import React, { useRef, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowDownToLine, ArrowUpFromLine, ChevronLeft, ChevronRight, FileSpreadsheet, Loader2, RotateCcw, Search, SlidersHorizontal, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useDebounce } from "@/hooks/use-debounce";
import {
    agriService, apiErrorMessage,
    type AgriInstallmentFilters, type AgriInstallmentRow, type InstallmentAging, type InstallmentSide, type InstallmentStatus,
} from "@/services/AgriService";
import { fmt, today } from "@/services/agriPayments";
import DateField, { arabicDate } from "./DateField";
import InstallmentRow, { methodName, TYPES, weekday } from "./InstallmentRow";
import { buildXlsx, downloadBlob, type XlsxCell, type XlsxColumn } from "./Xlsx";

const PER_PAGE = 50;

/** الجزئين: فلوس داخلة من العملاء، وفلوس استرجاع خارجة ليهم */
const SIDES = {
    collect: { title: "على العملاء", hint: "أقساط هيدفعوها لينا", unit: "قسط", done: "اتحصل", dated: "تاريخ التحصيل الفعلي", icon: ArrowDownToLine, on: "bg-[#174C3C] text-white", mark: "bg-[#E5B64D]", soft: "text-[#174C3C]" },
    refund: { title: "استرجاع للعملاء", hint: "فلوس هندفعها ليهم", unit: "دفعة", done: "اتصرف", dated: "تاريخ الصرف الفعلي", icon: ArrowUpFromLine, on: "bg-[#9A3B26] text-white", mark: "bg-[#F2C4A8]", soft: "text-[#9A3B26]" },
} as const;

/** value = المبلغ المهم في كل حالة */
const TABS: { key: InstallmentStatus; label: string; value: "remaining" | "paid" | "amount" }[] = [
    { key: "overdue", label: "متأخر", value: "remaining" },
    { key: "upcoming", label: "قادم", value: "remaining" },
    { key: "paid", label: "", value: "paid" },
    { key: "all", label: "الكل", value: "amount" },
];

const AGING: Record<InstallmentAging, { label: string; color: string }> = {
    d30: { label: "لحد 30 يوم", color: "bg-[#E5B64D]" },
    d60: { label: "31 إلى 60", color: "bg-[#DB8A3C]" },
    d90: { label: "61 إلى 90", color: "bg-[#C8643A]" },
    older: { label: "أكتر من 90", color: "bg-[#8F2F20]" },
};

const STATUS_NAME = { overdue: "متأخر", upcoming: "قادم", paid: "خلص" };

const at = (date: string) => new Date(`${date}T00:00:00Z`);
const iso = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);
const addDays = (date: string, by: number) => new Date(at(date).getTime() + by * 86400000).toISOString().slice(0, 10);
const show = (date: string, options: Intl.DateTimeFormatOptions) => at(date).toLocaleDateString("ar-EG-u-nu-latn", { ...options, timeZone: "UTC" });
const fullDay = (date: string) => `${weekday(date)} ${arabicDate(date)}`;

function presets() {
    const now = today();
    const [y, m] = now.split("-").map(Number);
    const month = (by: number) => ({ from: iso(y, m - 1 + by, 1), to: iso(y, m + by, 0) });
    const day = (by: number) => ({ from: addDays(now, by), to: addDays(now, by) });
    return [
        { label: "امبارح", ...day(-1) }, { label: "النهارده", ...day(0) }, { label: "بكرة", ...day(1) },
        { label: "آخر 7 أيام", from: addDays(now, -6), to: now }, { label: "الشهر اللي فات", ...month(-1) }, { label: "الشهر ده", ...month(0) }, { label: "الشهر الجاي", ...month(1) },
        { label: "السنة دي", from: `${y}-01-01`, to: `${y}-12-31` },
    ];
}

/** أعمدة ملف Excel: جدول الأقساط، أو سندات فعلية بكل بياناتها */
function excelColumns(side: InstallmentSide, vouchers: boolean): (XlsxColumn & { cell: (r: AgriInstallmentRow) => XlsxCell })[] {
    const out = side === "refund";
    type Column = ReturnType<typeof excelColumns>[number];
    const when = (on: boolean, ...columns: Column[]) => (on ? columns : []);
    return [
        ...when(vouchers,
            { header: out ? "تاريخ الصرف" : "تاريخ التحصيل", width: 15, type: "date", cell: (r) => r.paid_at },
            { header: "الوقت", width: 9, cell: (r) => r.vouchers[0]?.time }),
        ...when(!vouchers, { header: "تاريخ الاستحقاق", width: 16, type: "date", cell: (r) => r.due_date }),
        { header: "العميل", width: 26, cell: (r) => r.customer_name },
        { header: "الهاتف", width: 16, cell: (r) => r.phone },
        { header: "رقم العقد", width: 19, cell: (r) => r.contract_number },
        { header: out ? "نوع الاسترجاع" : "النوع", width: 15, cell: (r) => TYPES[r.type] },
        { header: out ? "الدفعة" : "القسط", width: 12, cell: (r) => (r.number ? `${r.number} من ${r.of}` : null) },
        ...when(vouchers,
            { header: "المبلغ", width: 15, type: "money", total: true, cell: (r) => r.paid_amount },
            { header: "الطريقة", width: 13, cell: (r) => r.vouchers[0] && methodName(r.vouchers[0].method) },
            { header: "رقم السند", width: 22, cell: (r) => r.vouchers[0]?.receipt_number },
            { header: "المرجع", width: 16, cell: (r) => r.vouchers[0]?.reference },
            { header: "البنك", width: 16, cell: (r) => r.vouchers[0]?.bank_name },
            { header: "رقم الشيك", width: 14, cell: (r) => r.vouchers[0]?.cheque_number },
            { header: "تاريخ الشيك", width: 14, type: "date", cell: (r) => r.vouchers[0]?.cheque_date },
            { header: "الخزنة", width: 16, cell: (r) => r.vouchers[0]?.treasury },
            { header: "الموظف", width: 18, cell: (r) => r.vouchers[0]?.cashier },
            { header: "معاد الاستحقاق", width: 15, type: "date", cell: (r) => r.due_date }),
        ...when(!vouchers,
            { header: "القيمة", width: 15, type: "money", total: true, cell: (r) => r.amount },
            { header: out ? "المصروف" : "المدفوع", width: 15, type: "money", total: true, cell: (r) => r.paid_amount },
            { header: "المتبقي", width: 15, type: "money", total: true, cell: (r) => r.remaining },
            { header: "الحالة", width: 12, cell: (r) => STATUS_NAME[r.status] },
            { header: "أيام التأخير", width: 13, type: "alert", cell: (r) => (r.status === "overdue" ? -r.days : null) }),
        ...when(!vouchers && !out, { header: "مؤجل إلى", width: 14, type: "date", cell: (r) => r.promised_at }),
        { header: out ? "الأرض الراجعة" : "الأرض", width: 36, cell: (r) => r.land },
        ...when(out, { header: "سبب الارتجاع", width: 24, cell: (r) => r.reason }),
        { header: "المندوب", width: 18, cell: (r) => r.representative },
        ...when(vouchers, { header: "ملاحظات", width: 26, cell: (r) => r.vouchers[0]?.notes }),
    ];
}

const field = "h-11 w-full rounded-xl border-0 bg-slate-100 px-3 text-sm text-slate-900 outline-none transition-colors hover:bg-slate-200/70 focus-visible:bg-white focus-visible:ring-2 focus-visible:ring-[#2F7D4F]";
const focus = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5B64D]";

/** تقرير الأقساط بجزئيه: اللي على العملاء، واسترجاع العقود اللي للعملاء */
export default function InstallmentsReport({ onOpen }: { onOpen: (contractId: number, side: InstallmentSide, installmentId: number) => void }) {
    const [side, setSide] = useState<InstallmentSide>("collect");
    const [status, setStatus] = useState<InstallmentStatus>("overdue");
    const [from, setFrom] = useState("");
    const [to, setTo] = useState("");
    const [aging, setAging] = useState<InstallmentAging | "">("");
    const [method, setMethod] = useState("");
    const [picker, setPickerState] = useState<"day" | "from" | "to" | null>(null);
    const opened = useRef(picker);
    const setPicker = (key: typeof picker) => { opened.current = key; setPickerState(key); };
    const [type, setType] = useState<"" | "crops" | "services">("");
    const [location, setLocation] = useState("");
    const [search, setSearch] = useState("");
    const [sort, setSort] = useState<"date" | "amount">("date");
    const [page, setPage] = useState(1);
    const [panel, setPanel] = useState(false);
    const [exporting, setExporting] = useState(false);

    const text = useDebounce(search.trim(), 300);
    const vouchers = status === "paid";
    const day = from && from === to ? from : "";
    const look = SIDES[side];

    const filters: AgriInstallmentFilters = {
        side, status, sort,
        ...(from && { from }), ...(to && { to }), ...(type && { type }), ...(text && { search: text }),
        ...(location && { location_id: Number(location) }), ...(aging && status === "overdue" && { aging }), ...(method && vouchers && { method }),
    };
    // المفتاح بيبدأ بـ agri-report علشان يتحدث لوحده بعد أي تحصيل أو صرف
    const query = useQuery({
        queryKey: ["agri-report", "installments", filters, page],
        queryFn: () => agriService.getInstallmentsReport({ ...filters, page, per_page: PER_PAGE }),
        placeholderData: keepPreviousData,
    });
    const locations = useQuery({ queryKey: ["agri-locations"], queryFn: () => agriService.getLocations() }).data ?? [];

    const report = query.data;
    const rows = report?.rows ?? [];
    const owedTo = (s: InstallmentSide) => (report ? report.sides[s].overdue.remaining + report.sides[s].upcoming.remaining : 0);
    const extra = [from || to, type, location].filter(Boolean).length;
    const filtered = !!(extra || search || aging || method);

    // أي تغيير في الفلتر بيرجع لأول صفحة
    const set = <T,>(change: (v: T) => void) => (v: T) => { change(v); setPage(1); };
    /** مدة جديدة وانت على متأخر أو قادم بتعرض كل أقساطها، والسندات الفعلية بتفضل زي ما هي */
    const setRange = (a: string, b: string) => {
        setFrom(a); setTo(b); setAging(""); setMethod(""); setPage(1);
        if ((a || b) && status !== "paid") setStatus("all");
    };
    const props = (key: "day" | "from" | "to") => ({ open: picker === key, onOpenChange: (on: boolean) => { if (on || opened.current === key) setPicker(on ? key : null); }, keepFocus: () => opened.current !== null });
    const clear = () => { setRange("", ""); setType(""); setLocation(""); setSearch(""); setMethod(""); setStatus("overdue"); };

    const period = day ? fullDay(day) : from && to ? `من ${arabicDate(from)} إلى ${arabicDate(to)}` : from ? `من ${arabicDate(from)}` : to ? `لحد ${arabicDate(to)}` : "كل المواعيد";

    async function exportExcel() {
        setExporting(true);
        try {
            const all: AgriInstallmentRow[] = [];
            for (let p = 1, last = 1; p <= last; p++) {
                const part = await agriService.getInstallmentsReport({ ...filters, page: p, per_page: 500 });
                all.push(...part.rows);
                last = part.pagination.last_page;
            }
            const name = { overdue: "متأخر", upcoming: "قادم", paid: look.done, all: "الكل" }[status];
            const title = `${side === "refund" ? "دفعات الاسترجاع للعملاء" : "الأقساط على العملاء"} - ${name}`;
            const picked = [
                `المدة: ${period} (${vouchers ? look.dated : "تاريخ الاستحقاق"})`,
                aging && status === "overdue" && `مدة التأخير: ${AGING[aging].label} يوم`,
                method && vouchers && `الطريقة: ${methodName(method)}`,
                side === "collect" && type && `النوع: ${TYPES[type]}`,
                location && `الأرض: ${locations.find((l) => String(l.id) === location)?.name ?? ""}`,
                text && `بحث: ${text}`,
            ].filter(Boolean).join("   |   ");
            const columns = excelColumns(side, vouchers);
            downloadBlob(
                buildXlsx({ sheet: side === "refund" ? "الاسترجاع" : "الأقساط", title, notes: [picked, `تاريخ التقرير: ${today()}   |   العدد: ${all.length}`], columns, rows: all.map((r) => columns.map((c) => c.cell(r))) }),
                `${title} ${today()}.xlsx`,
            );
            toast.success(`نزل ملف Excel فيه ${all.length} ${vouchers ? "سند" : look.unit}`);
        } catch (e) {
            toast.error(apiErrorMessage(e, "الملف مانزلش، جرّب تاني"));
        } finally {
            setExporting(false);
        }
    }

    return (
        <div className="space-y-4">
            {/* الجزئين */}
            <div role="tablist" aria-label="نوع الأقساط" className="grid gap-3 md:grid-cols-2">
                {(Object.keys(SIDES) as InstallmentSide[]).map((key) => {
                    const s = SIDES[key];
                    const on = side === key;
                    const Icon = s.icon;
                    const sums = report?.sides[key];
                    const total = owedTo(key);
                    return (
                        <button key={key} type="button" role="tab" aria-selected={on} onClick={() => { setSide(key); setAging(""); setMethod(""); setPage(1); }}
                            className={`rounded-[28px] p-5 text-start transition-colors sm:p-6 ${focus} ${on ? s.on : "bg-white text-slate-900 ring-1 ring-inset ring-slate-200 hover:bg-slate-50"}`}>
                            <span className="flex items-start justify-between gap-3">
                                <span>
                                    <span className="block text-lg font-extrabold">{s.title}</span>
                                    <span className={`block text-sm ${on ? "text-white/80" : "text-slate-500"}`}>{s.hint}</span>
                                </span>
                                <Icon className={`h-6 w-6 shrink-0 ${on ? "text-white" : s.soft}`} />
                            </span>
                            <span className="mt-4 block text-3xl font-black tabular-nums sm:text-4xl">{report ? fmt(total) : "..."}</span>
                            <span aria-hidden className={`mt-4 flex h-2 overflow-hidden rounded-full ${on ? "bg-white/20" : "bg-slate-100"}`}>
                                <i className={on ? s.mark : "bg-red-500"} style={{ width: `${total ? ((sums?.overdue.remaining ?? 0) / total) * 100 : 0}%` }} />
                            </span>
                            <span className="mt-2.5 flex flex-wrap justify-between gap-x-4 gap-y-1 text-sm tabular-nums">
                                <span><b>{fmt(sums?.overdue.remaining)}</b> متأخر ({sums?.overdue.count ?? 0})</span>
                                <span className={on ? "text-white/80" : "text-slate-500"}><b>{fmt(sums?.upcoming.remaining)}</b> قادم ({sums?.upcoming.count ?? 0})</span>
                            </span>
                        </button>
                    );
                })}
            </div>

            {/* الفلتر: ظاهر على الشاشات الكبيرة، وبيفتح بزرار على الموبايل */}
            <Button variant="outline" aria-expanded={panel} className="h-12 w-full justify-between rounded-2xl border-slate-200 bg-white px-4 font-bold lg:hidden" onClick={() => setPanel(!panel)}>
                <span className="flex items-center"><SlidersHorizontal className="me-2 h-4 w-4" />فلتر بالتاريخ{extra > 0 && ` (${extra})`}</span>
                {panel && <X className="h-4 w-4" />}
            </Button>
            <section aria-label="الفلتر" className={`space-y-3 rounded-[28px] bg-white p-4 ring-1 ring-inset ring-slate-200 sm:px-6 sm:py-5 lg:block ${panel ? "" : "hidden"}`}>
                <div className={`grid grid-cols-2 gap-3 ${side === "refund" ? "lg:grid-cols-4" : "lg:grid-cols-5"}`}>
                    <div className="col-span-2 lg:col-span-1"><DateField label="يوم معين" value={day} onChange={(v) => setRange(v, v)} {...props("day")} /></div>
                    {/* بعد "من" بيفتح "إلى" لوحده */}
                    <DateField label="من تاريخ" value={day ? "" : from} max={day ? undefined : to || undefined} onChange={(v) => { setRange(v, day ? "" : to); if (v && (day || !to)) setPicker("to"); }} {...props("from")} />
                    <DateField label="إلى تاريخ" value={day ? "" : to} min={day ? undefined : from || undefined} onChange={(v) => setRange(day ? "" : from, v)} {...props("to")} />
                    <label className="text-xs font-semibold text-slate-600">الأرض
                        <select value={location} onChange={(e) => set(setLocation)(e.target.value)} className={`${field} mt-1`}>
                            <option value="">كل الأراضي</option>{locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                        </select>
                    </label>
                    {side === "collect" && (
                        <label className="text-xs font-semibold text-slate-600">نوع القسط
                            <select value={type} onChange={(e) => set(setType)(e.target.value as typeof type)} className={`${field} mt-1`}>
                                <option value="">محاصيل وخدمات</option><option value="crops">محاصيل بس</option><option value="services">خدمات بس</option>
                            </select>
                        </label>
                    )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <div role="group" aria-label="مدد جاهزة" className="grid w-full grid-cols-3 gap-2 sm:flex sm:w-auto">
                        {presets().map((p) => {
                            const on = from === p.from && to === p.to;
                            return <button key={p.label} type="button" aria-pressed={on} onClick={() => (on ? setRange("", "") : setRange(p.from, p.to))} className={`min-h-10 rounded-xl px-2 text-sm font-bold transition-colors sm:px-4 ${focus} ${on ? look.on : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}>{p.label}</button>;
                        })}
                    </div>
                    {filtered && <Button variant="ghost" className="h-10 w-full rounded-xl text-slate-700 sm:ms-auto sm:w-auto" onClick={clear}><RotateCcw className="me-2 h-4 w-4" />امسح الفلتر</Button>}
                </div>
            </section>

            <section aria-label={look.title} className="min-w-0 overflow-hidden rounded-[28px] bg-white ring-1 ring-inset ring-slate-200">
                <header className="flex flex-wrap items-center gap-3 p-4 sm:px-6 sm:pt-5">
                    <div className="flex min-w-0 flex-1 items-center gap-1">
                        {day && <button type="button" aria-label="اليوم اللي قبله" onClick={() => setRange(addDays(day, -1), addDays(day, -1))} className={`grid h-10 w-10 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-700 hover:bg-slate-200 ${focus}`}><ChevronRight className="h-5 w-5" /></button>}
                        <div className={day ? "px-2" : ""}>
                            <h2 aria-live="polite" className="text-lg font-black text-slate-900 sm:text-xl">{period}</h2>
                            <p className="text-sm text-slate-500">حسب {vouchers ? look.dated : "تاريخ الاستحقاق"}</p>
                        </div>
                        {day && <button type="button" aria-label="اليوم اللي بعده" onClick={() => setRange(addDays(day, 1), addDays(day, 1))} className={`grid h-10 w-10 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-700 hover:bg-slate-200 ${focus}`}><ChevronLeft className="h-5 w-5" /></button>}
                    </div>
                    <Button className={`h-11 w-full rounded-xl px-5 font-bold sm:w-auto ${side === "refund" ? "bg-[#9A3B26] text-white hover:bg-[#7F2F1D]" : "bg-[#174C3C] text-white hover:bg-[#103B2F]"}`} disabled={exporting || !report?.totals.count} onClick={exportExcel}>
                        {exporting ? <Loader2 className="me-2 h-4 w-4 animate-spin" /> : <FileSpreadsheet className="me-2 h-4 w-4" />}{exporting ? "بيجهز الملف..." : "نزّل Excel"}
                    </Button>
                </header>

                <div className="px-4 sm:px-6">
                    <div role="tablist" aria-label="الحالة" className="grid grid-cols-2 gap-1 rounded-2xl bg-slate-100 p-1 sm:grid-cols-4">
                        {TABS.map(({ key, label, value }) => {
                            const on = status === key;
                            return (
                                <button key={key} type="button" role="tab" aria-selected={on} onClick={() => set(setStatus)(key)} className={`rounded-xl px-3 py-2 text-start transition-colors ${focus} ${on ? "bg-white shadow-sm" : "hover:bg-white/60"}`}>
                                    <span className={`flex justify-between gap-2 text-sm font-bold ${on ? (key === "overdue" ? "text-red-700" : look.soft) : "text-slate-600"}`}>{label || look.done}<span className="tabular-nums">{report?.tabs[key].count ?? ""}</span></span>
                                    <span className={`block truncate text-sm font-semibold tabular-nums ${on ? "text-slate-900" : "text-slate-500"}`}>{report ? fmt(report.tabs[key][value]) : "..."}</span>
                                </button>
                            );
                        })}
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                        <div className="relative min-w-0 flex-1 basis-60">
                            <Search className="pointer-events-none absolute start-3 top-3.5 h-4 w-4 text-slate-500" />
                            <input type="search" aria-label="بحث في الأقساط" placeholder={vouchers ? "اسم العميل أو رقم العقد أو رقم السند" : "اسم العميل أو تليفونه أو رقم العقد"} value={search} onChange={(e) => set(setSearch)(e.target.value)} className={`${field} ps-9`} />
                        </div>
                        <select aria-label="الترتيب" value={sort} onChange={(e) => set(setSort)(e.target.value as typeof sort)} className={`${field} sm:w-40`}>
                            <option value="date">بالتاريخ</option><option value="amount">الأكبر مبلغاً</option>
                        </select>
                    </div>
                    {/* السندات مقسومة على طريقة الدفع */}
                    {vouchers && report && report.methods.length > 0 && (
                        <div role="group" aria-label="طريقة الدفع" className="mt-3 flex flex-wrap gap-2">
                            {report.methods.map((x) => (
                                <button key={x.key} type="button" aria-pressed={method === x.key} onClick={() => set(setMethod)(method === x.key ? "" : x.key)} className={`min-h-11 rounded-xl px-4 text-sm transition-colors ${focus} ${method === x.key ? look.on : "bg-slate-100 text-slate-700 hover:bg-slate-200"}`}>
                                    <span className="font-semibold">{methodName(x.key)}</span> <b className="tabular-nums">{fmt(x.amount)}</b> <span className="tabular-nums opacity-75">({x.count})</span>
                                </button>
                            ))}
                        </div>
                    )}

                    {/* مدة التأخير: طول كل جزء بنسبة مبلغه */}
                    {status === "overdue" && report && report.tabs.overdue.remaining > 0 && (
                        <div className="mt-4">
                            <div aria-hidden className="flex h-2.5 gap-0.5 overflow-hidden rounded-full">
                                {report.aging.filter((a) => a.remaining > 0).map((a) => <i key={a.key} className={`min-w-1.5 transition-opacity ${AGING[a.key].color} ${aging && aging !== a.key ? "opacity-25" : ""}`} style={{ flexGrow: a.remaining, flexBasis: 0 }} />)}
                            </div>
                            <div role="group" aria-label="مدة التأخير" className="mt-1.5 grid grid-cols-2 gap-1 sm:grid-cols-4">
                                {report.aging.map((a) => (
                                    <button key={a.key} type="button" aria-pressed={aging === a.key} disabled={!a.count} onClick={() => set(setAging)(aging === a.key ? "" : a.key)} className={`rounded-xl px-2.5 py-1.5 text-start transition-colors disabled:opacity-40 ${focus} ${aging === a.key ? "bg-red-50" : "enabled:hover:bg-slate-50"}`}>
                                        <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-600"><i className={`h-2 w-2 shrink-0 rounded-full ${AGING[a.key].color}`} />{AGING[a.key].label}</span>
                                        <span className="block text-sm font-extrabold tabular-nums text-slate-900">{fmt(a.remaining)}</span>
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}
                </div>

                <div className={`mt-3 transition-opacity ${query.isPlaceholderData ? "opacity-50" : ""}`} aria-busy={query.isFetching}>
                    {query.isLoading ? <div className="space-y-3 p-6" aria-label="جاري التحميل">{[1, 2, 3, 4].map((i) => <div key={i} className="h-16 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none" />)}</div>
                        : query.isError && !report ? (
                            <div className="p-10 text-center">
                                <p className="font-bold text-slate-900">{apiErrorMessage(query.error, "تقرير الأقساط ماتحملش")}</p>
                                <Button variant="outline" className="mt-4 h-10 rounded-xl" onClick={() => query.refetch()}>حاول تاني</Button>
                            </div>
                        ) : rows.length === 0 ? (
                            <div className="p-10 text-center">
                                <p className="font-bold text-slate-900">{day ? `مفيش ${vouchers ? "سندات" : side === "refund" ? "دفعات مستحقة" : "أقساط مستحقة"} في اليوم ده` : filtered ? "مفيش نتايج بالفلتر ده" : status === "overdue" ? "مفيش حاجة متأخرة" : side === "refund" ? "مفيش دفعات استرجاع هنا" : "مفيش أقساط هنا"}</p>
                                {filtered && <Button variant="outline" className="mt-4 h-10 rounded-xl" onClick={clear}>امسح الفلتر</Button>}
                            </div>
                        ) : (
                            <ul className="px-2 sm:px-3">
                                {rows.map((r, i) => {
                                    const dateOf = (x: AgriInstallmentRow) => ((vouchers ? x.paid_at : x.due_date) ?? "").slice(0, 7);
                                    const month = dateOf(r);
                                    return (
                                        <li key={`${vouchers}-${r.id}`}>
                                            {!day && month && (sort === "amount" || i === 0 || dateOf(rows[i - 1]) !== month) && <h3 className={`px-2 pt-5 text-sm font-extrabold text-slate-600 sm:px-3 ${sort === "amount" ? "!pt-2 text-xs font-semibold" : ""}`}>{show(`${month}-01`, { month: "long", year: "numeric" })}</h3>}
                                            <InstallmentRow row={r} side={side} voucher={vouchers} onOpen={() => onOpen(r.contract_id, side, r.installment_id ?? r.id)} />
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                </div>

                {report && rows.length > 0 && (
                    <footer className="mt-3 flex flex-wrap items-center justify-between gap-x-8 gap-y-2 border-t border-slate-200 px-4 py-4 tabular-nums sm:px-6">
                        <b className="text-slate-900">{report.totals.count} {vouchers ? "سند" : look.unit}</b>
                        <dl className="flex flex-wrap gap-x-8 gap-y-2">
                            {(vouchers ? [[look.done, report.totals.paid] as const] : [["القيمة", report.totals.amount], [side === "refund" ? "اتصرف" : "اتدفع", report.totals.paid], ["المتبقي", report.totals.remaining]] as const).map(([k, v]) => (
                                <div key={k} className="flex items-baseline gap-2"><dt className="text-sm text-slate-500">{k}</dt><dd className={`font-black ${k === "المتبقي" || vouchers ? `text-xl ${look.soft}` : "text-slate-800"}`}>{fmt(v)}</dd></div>
                            ))}
                        </dl>
                    </footer>
                )}
                {report && report.pagination.last_page > 1 && (
                    <nav aria-label="صفحات الأقساط" className="flex items-center justify-center gap-4 border-t border-slate-200 p-3 text-sm text-slate-600">
                        <Button variant="outline" className="h-10 rounded-xl" disabled={page <= 1 || query.isFetching} onClick={() => setPage(page - 1)}><ChevronRight className="me-1 h-4 w-4" />السابق</Button>
                        <span className="tabular-nums">صفحة {report.pagination.current_page} من {report.pagination.last_page}</span>
                        <Button variant="outline" className="h-10 rounded-xl" disabled={page >= report.pagination.last_page || query.isFetching} onClick={() => setPage(page + 1)}>التالي<ChevronLeft className="ms-1 h-4 w-4" /></Button>
                    </nav>
                )}
            </section>
        </div>
    );
}