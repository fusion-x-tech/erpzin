import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useReactToPrint } from "react-to-print";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AlertTriangle, ChevronDown, FileSpreadsheet, Printer } from "lucide-react";
import { toast } from "sonner";
import MainLayout from "@/components/layout/MainLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { agriService, type AgriCashRow, type AgriReport } from "@/services/AgriService";
import { addMonths, fmt, METHODS, today, type Method } from "@/services/agriPayments";
import { Chip, Field, inputClass, Meter, selectClass } from "@/components/agri/shared";
import CustomersBoard from "@/components/agri/CustomersBoard";
import CustomerSheet from "@/components/agri/CustomerSheet";
import type { CustomerRow } from "@/components/agri/customerBoard";
import { useCompany } from "@/components/agri/printSettings";
import type { ContractTab } from "@/components/agri/ContractDetailsDialog";
import api from "@/lib/api";

const ContractDetailsDialog = lazy(() => import("@/components/agri/ContractDetailsDialog"));

// متحقق منهم لعمى الألوان وللوضع الفاتح والداكن
const IN = "#0E8A5F";
const OUT = "#C2571A";
const PAGE = 50;
const KIND: Record<string, string> = { crops: "قسط محاصيل", services: "قسط خدمات", down_crops: "مقدم محاصيل", down_services: "مقدم خدمات" };
const AGING: Record<string, string> = { not_due: "لسه ماستحقش", "1_30": "متأخر 1 - 30 يوم", "31_60": "متأخر 31 - 60 يوم", "61_90": "متأخر 61 - 90 يوم", "90_plus": "متأخر أكتر من 90 يوم" };
const method = (m: string | null) => METHODS[m as Method] ?? "—";

const yearStart = () => `${today().slice(0, 4)}-01-01`;
const monthStart = () => `${today().slice(0, 7)}-01`;
const PERIODS: [string, () => [string, string]][] = [
    ["الشهر ده", () => [monthStart(), today()]],
    ["آخر 3 شهور", () => [addMonths(monthStart(), -2), today()]],
    ["السنة دي", () => [yearStart(), today()]],
    ["السنة اللي فاتت", () => { const y = Number(today().slice(0, 4)) - 1; return [`${y}-01-01`, `${y}-12-31`]; }],
];

interface Column<T> { label: string; value: (row: T) => string | number | null; money?: boolean; ltr?: boolean }

/** جدول واحد للشاشة والطباعة: على الشاشة بيكبر 50 صف كل مرة، وفي الطباعة كامل */
function ReportTable<T>({ rows, columns, empty, onRow, all, keyOf }: {
    rows: T[]; columns: Column<T>[]; empty: string; onRow?: (row: T) => void; all?: boolean; keyOf: (row: T, i: number) => string | number;
}) {
    const [limit, setLimit] = useState(PAGE);
    if (!rows.length) return <p className="rounded-2xl border border-dashed p-10 text-center text-sm text-muted-foreground">{empty}</p>;
    const totals = columns.map((c) => (c.money ? rows.reduce((s, r) => s + Number(c.value(r) || 0), 0) : null));
    const visible = all ? rows : rows.slice(0, limit);
    return (
        <div className="overflow-hidden rounded-2xl border bg-card print:rounded-none">
            <div className="overflow-x-auto print:overflow-visible">
                <table className="w-full text-sm tabular-nums print:text-xs">
                    <thead className="bg-muted/60"><tr>{columns.map((c) => <th key={c.label} className="whitespace-nowrap px-4 py-3 text-start font-bold print:px-2 print:py-1">{c.label}</th>)}</tr></thead>
                    <tbody>
                        {visible.map((r, i) => (
                            <tr key={keyOf(r, i)} onClick={onRow && (() => onRow(r))} className={`border-t print:break-inside-avoid ${onRow ? "cursor-pointer hover:bg-muted/40" : ""}`}>
                                {columns.map((c, x) => {
                                    const v = c.value(r);
                                    const text = c.money ? fmt(v) : v || "—";
                                    return (
                                        <td key={c.label} className={`px-4 py-3 print:px-2 print:py-1 ${c.money ? "font-semibold" : ""}`}>
                                            {x === 0 && onRow
                                                ? <button type="button" className="font-bold text-[#1F7A5C] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:text-emerald-400" onClick={(e) => { e.stopPropagation(); onRow(r); }}><bdi dir={c.ltr ? "ltr" : undefined}>{text}</bdi></button>
                                                : c.ltr ? <bdi dir="ltr">{text}</bdi> : text}
                                        </td>
                                    );
                                })}
                            </tr>
                        ))}
                    </tbody>
                    <tfoot className="table-row-group border-t-2 bg-muted/40"><tr>{totals.map((t, i) => <td key={i} className="px-4 py-3 font-extrabold print:px-2 print:py-1">{t !== null ? fmt(t) : i === 0 ? `الإجمالي (${rows.length})` : ""}</td>)}</tr></tfoot>
                </table>
            </div>
            {visible.length < rows.length && (
                <button type="button" onClick={() => setLimit(limit + PAGE)} className="flex h-11 w-full items-center justify-center gap-2 border-t text-sm font-semibold hover:bg-muted print:hidden">
                    <ChevronDown className="h-4 w-4" />عرض المزيد ({rows.length - visible.length})
                </button>
            )}
        </div>
    );
}

const cashColumns = (out: boolean): Column<AgriCashRow>[] => [
    { label: "رقم العقد", value: (r) => r.contract_number, ltr: true },
    { label: "التاريخ", value: (r) => r.date },
    { label: "العميل", value: (r) => r.customer_name },
    ...(out ? [] : [{ label: "البيان", value: (r: AgriCashRow) => KIND[r.kind ?? ""] ?? null }]),
    { label: "الطريقة", value: (r) => method(r.method) },
    { label: out ? "رقم السند" : "رقم الإيصال", value: (r) => r.receipt_number, ltr: true },
    { label: "الخزنة", value: (r) => r.treasury_name },
    { label: "المستخدم", value: (r) => r.created_by_name },
    { label: "المبلغ", value: (r) => r.amount, money: true },
];
const receivableColumns: Column<AgriReport["receivables"][number]>[] = [
    { label: "العميل", value: (r) => r.customer_name }, { label: "الهاتف", value: (r) => r.phone, ltr: true }, { label: "العقود", value: (r) => r.contracts },
    { label: "إجمالي العقود", value: (r) => r.total, money: true }, { label: "المدفوع", value: (r) => r.paid, money: true },
    { label: "المتبقي", value: (r) => r.remaining, money: true }, { label: "منه متأخر", value: (r) => r.overdue, money: true },
];
const cropColumns: Column<AgriReport["crops"][number]>[] = [
    { label: "المحصول", value: (r) => r.name }, { label: "الفدادين", value: (r) => r.feddan, money: true }, { label: "القيمة", value: (r) => r.value, money: true },
];
const repColumns: Column<AgriReport["representatives"][number]>[] = [
    { label: "المندوب", value: (r) => r.name }, { label: "العقود", value: (r) => r.contracts },
    { label: "قيمة العقود", value: (r) => r.value, money: true }, { label: "المتحصل منها", value: (r) => r.collected, money: true },
];
const landColumns: Column<any>[] = [
    { label: "الأرض", value: (r) => r.name }, { label: "الإجمالي (فدان)", value: (r) => r.total_feddan, money: true },
    { label: "المحجوز", value: (r) => r.used_feddan, money: true }, { label: "المتاح", value: (r) => r.available_feddan, money: true },
    { label: "الإشغال", value: (r) => `${r.total_feddan ? Math.round((r.used_feddan / r.total_feddan) * 100) : 0}%` },
];

function Stat({ label, value, detail, alert }: { label: string; value: string; detail?: string; alert?: boolean }) {
    return (
        <div className="rounded-2xl border bg-card p-4 print:break-inside-avoid print:p-2">
            <p className="flex items-center gap-1.5 text-sm text-muted-foreground">{alert && <AlertTriangle className="h-4 w-4 text-red-600" />}{label}</p>
            <p className="mt-1 text-2xl font-black tabular-nums print:text-base">{value}</p>
            {detail && <p className="mt-1 text-xs text-muted-foreground">{detail}</p>}
        </div>
    );
}

export default function AgriReports() {
    const [range, setRange] = useState<[string, string]>(() => PERIODS[2][1]());
    const [locationId, setLocationId] = useState("");
    const [repId, setRepId] = useState("");
    const [tab, setTab] = useState("overview");
    const [viewed, setViewed] = useState<{ id: number; tab: ContractTab } | null>(null);
    const [customer, setCustomer] = useState<CustomerRow | null>(null);
    // تبويب العملاء بيمشي بالشهر وليه فلاتره وطباعته
    const byMonth = tab === "customers";
    const [from, to] = range;
    const valid = Boolean(from && to && from <= to);
    const company = useCompany();

    const reportQ = useQuery({
        queryKey: ["agri-report", from, to, locationId, repId],
        queryFn: () => agriService.getReport({ from, to, ...(locationId ? { location_id: locationId } : {}), ...(repId ? { sales_representative_id: repId } : {}) }),
        enabled: valid, placeholderData: keepPreviousData,
    });
    const locations: any[] = useQuery({ queryKey: ["agri-locations"], queryFn: () => agriService.getLocations() }).data ?? [];
    const reps: any[] = useQuery({ queryKey: ["agri-reps"], queryFn: async () => (await api.post("/sales-representative/index", { page: 1, per_page: 200 })).data?.data ?? [] }).data ?? [];
    const r = reportQ.data;
    const lands = locationId ? locations.filter((l) => String(l.id) === locationId) : locations;

    const chart = useMemo(() => (r?.monthly ?? []).map((m) => ({
        ...m, label: new Date(`${m.month}-01T00:00:00`).toLocaleDateString("ar-EG-u-nu-latn", { month: "short", year: "2-digit" }),
    })), [r]);

    const printRef = useRef<HTMLDivElement>(null);
    // نسخة الطباعة فيها كل الصفوف، فبتترسم وقت الطباعة بس
    const [printing, setPrinting] = useState(false);
    const print = useReactToPrint({
        contentRef: printRef, documentTitle: `تقرير الاستثمار الزراعي ${from} ${to}`,
        pageStyle: "@page { size: A4 landscape; margin: 10mm; }", onAfterPrint: () => setPrinting(false),
    });
    const printFn = useRef(print);
    printFn.current = print;
    useEffect(() => { if (printing) printFn.current(); }, [printing]);

    const exportExcel = async () => {
        if (!r) return;
        try {
            const XLSX = await import("xlsx");
            const book = XLSX.utils.book_new();
            const add = <T,>(name: string, rows: T[], columns: Column<T>[]) => {
                const sheet = XLSX.utils.aoa_to_sheet([columns.map((c) => c.label), ...rows.map((row) => columns.map((c) => c.value(row) ?? ""))]);
                sheet["!cols"] = columns.map(() => ({ wch: 18 }));
                XLSX.utils.book_append_sheet(book, sheet, name);
            };
            const t = r.totals;
            add("الملخص", [["الفترة", `${r.from} - ${r.to}`], ["عدد العقود الجديدة", t.contracts], ["قيمة العقود الجديدة", t.contract_value], ["المحصل", t.collected], ["المسترد للعملاء", t.refunded], ["الصافي", t.net],
            ["متبقي على العملاء", t.outstanding.amount], ["منه متأخر", t.overdue.amount], ["مستحق للعملاء", t.refunds_due.amount]] as [string, string | number][],
                [{ label: "البند", value: (x) => x[0] }, { label: "القيمة", value: (x) => x[1] }]);
            add("شهر بشهر", r.monthly, [{ label: "الشهر", value: (m) => m.month }, { label: "عقود جديدة", value: (m) => m.contracts }, { label: "المحصل", value: (m) => m.collected }, { label: "المسترد", value: (m) => m.refunded }]);
            add("التحصيلات", r.collections, cashColumns(false));
            add("الاسترجاع", r.refunds, cashColumns(true));
            add("مديونيات العملاء", r.receivables, receivableColumns);
            add("المحاصيل", r.crops, cropColumns);
            add("المناديب", r.representatives, repColumns);
            add("الأراضي", lands, landColumns);
            book.Workbook = { Views: [{ RTL: true }] };
            XLSX.writeFile(book, `agri-report-${r.from}-${r.to}.xlsx`);
        } catch {
            toast.error("تعذر تصدير الملف");
        }
    };

    const overview = r && (
        <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 print:grid-cols-4">
                <Stat label="المحصل" value={fmt(r.totals.collected)} detail={`${r.collections.length} عملية في الفترة`} />
                <Stat label="المسترد للعملاء" value={fmt(r.totals.refunded)} detail={`${r.refunds.length} سند في الفترة`} />
                <Stat label="صافي التحصيل" value={fmt(r.totals.net)} />
                <Stat label="عقود جديدة" value={fmt(r.totals.contract_value)} detail={`${r.totals.contracts} عقد`} />
                <Stat label="متبقي على العملاء" value={fmt(r.totals.outstanding.amount)} detail={`${r.totals.outstanding.count} قسط، حتى النهارده`} />
                <Stat label="منه متأخر" value={fmt(r.totals.overdue.amount)} detail={`${r.totals.overdue.count} قسط`} alert={r.totals.overdue.count > 0} />
                <Stat label="مستحق للعملاء" value={fmt(r.totals.refunds_due.amount)} detail={`${r.totals.refunds_due.count} قسط استرجاع`} />
                <Stat label="الأرض المتاحة" value={`${fmt(lands.reduce((s, l) => s + l.available_feddan, 0))} فدان`} detail={`من ${fmt(lands.reduce((s, l) => s + l.total_feddan, 0))}`} />
            </div>
            <div className="grid gap-5 xl:grid-cols-[1.6fr_1fr]">
                <section className="rounded-2xl border bg-card p-4 print:hidden">
                    <h2 className="font-extrabold">التحصيل والاسترجاع شهر بشهر</h2>
                    <div className="mt-3 h-72" dir="ltr">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={chart} barGap={2} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
                                <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
                                <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={12} tick={{ fontSize: 12, fill: "hsl(var(--muted-foreground))" }} />
                                <YAxis width={56} tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "hsl(var(--muted-foreground))" }} tickFormatter={(v) => Number(v).toLocaleString("en-US", { notation: "compact" })} />
                                <Tooltip cursor={{ fill: "hsl(var(--muted))", opacity: 0.5 }} formatter={(v: number, name) => [fmt(v), name]} contentStyle={{ direction: "rtl", background: "hsl(var(--card))", color: "hsl(var(--foreground))", border: "1px solid hsl(var(--border))", borderRadius: 12 }} itemStyle={{ color: "hsl(var(--foreground))" }} />
                                <Legend formatter={(v) => <span className="mx-1 text-sm text-foreground">{v}</span>} />
                                <Bar dataKey="collected" name="المحصل" fill={IN} radius={[4, 4, 0, 0]} maxBarSize={22} />
                                <Bar dataKey="refunded" name="المسترد" fill={OUT} radius={[4, 4, 0, 0]} maxBarSize={22} />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </section>
                <section className="rounded-2xl border bg-card p-4">
                    <h2 className="font-extrabold">أعمار المديونية</h2>
                    <p className="text-xs text-muted-foreground">أقساط العقود الشغالة حتى النهارده</p>
                    <ul className="mt-4 space-y-4">
                        {r.aging.map((a) => (
                            <li key={a.key} className="space-y-1.5">
                                <p className="flex justify-between gap-2 text-sm"><span>{AGING[a.key]} <span className="text-muted-foreground">({a.count})</span></span><b className="tabular-nums">{fmt(a.amount)}</b></p>
                                <Meter label={AGING[a.key]} value={r.totals.outstanding.amount ? (a.amount / r.totals.outstanding.amount) * 100 : 0} />
                            </li>
                        ))}
                    </ul>
                </section>
            </div>
            {r.by_method.length > 0 && (
                <section className="rounded-2xl border bg-card p-4 print:break-inside-avoid">
                    <h2 className="font-extrabold">التحصيل حسب طريقة الدفع</h2>
                    <ul className="mt-3 grid gap-x-8 gap-y-2 sm:grid-cols-2">
                        {r.by_method.map((m) => <li key={m.method} className="flex justify-between border-b py-2 text-sm"><span>{method(m.method)} <span className="text-muted-foreground">({m.count})</span></span><b className="tabular-nums">{fmt(m.amount)}</b></li>)}
                    </ul>
                </section>
            )}
        </div>
    );

    const openRow = (contractTab: ContractTab) => (row: AgriCashRow) => setViewed({ id: row.contract_id, tab: contractTab });
    const sections = (all: boolean): Record<string, { title: string; body: React.ReactNode }> | null => r ? {
        overview: { title: "الملخص", body: overview },
        customers: { title: "العملاء بالشهر", body: all ? null : <CustomersBoard onOpen={setCustomer} /> },
        collections: { title: "التحصيلات", body: <ReportTable all={all} rows={r.collections} columns={cashColumns(false)} keyOf={(x) => x.id} onRow={openRow("payments")} empty="مفيش تحصيلات في الفترة دي." /> },
        refunds: { title: "الاسترجاع", body: <ReportTable all={all} rows={r.refunds} columns={cashColumns(true)} keyOf={(x) => x.id} onRow={openRow("refund")} empty="مفيش مبالغ اتصرفت للعملاء في الفترة دي." /> },
        receivables: { title: "مديونيات العملاء", body: <ReportTable all={all} rows={r.receivables} columns={receivableColumns} keyOf={(_, i) => i} empty="مفيش عقود شغالة." /> },
        contracts: {
            title: "المحاصيل والمناديب", body: <div className="grid gap-5 xl:grid-cols-2">
                <ReportTable all={all} rows={r.crops} columns={cropColumns} keyOf={(_, i) => i} empty="مفيش عقود جديدة في الفترة دي." />
                <ReportTable all={all} rows={r.representatives} columns={repColumns} keyOf={(_, i) => i} empty="مفيش عقود جديدة في الفترة دي." />
            </div>,
        },
        lands: { title: "الأراضي", body: <ReportTable all={all} rows={lands} columns={landColumns} keyOf={(x) => x.id} empty="مفيش أراضي مسجلة." /> },
    } : null;
    const view = sections(false);
    const printed = printing ? sections(true)?.[tab] : undefined;

    return (
        <MainLayout activeItem="reports">
            <div dir="rtl" className="mx-auto w-full max-w-[1480px] space-y-5 pb-8">
                <header className="flex flex-wrap items-center justify-between gap-3">
                    <h1 className="text-2xl font-black">تقارير الاستثمار الزراعي</h1>
                    <div className={byMonth ? "hidden" : "flex gap-2"}>
                        <Button variant="outline" className="h-11 rounded-xl" disabled={!r} onClick={exportExcel}><FileSpreadsheet className="me-2 h-4 w-4" />Excel</Button>
                        <Button variant="outline" className="h-11 rounded-xl" disabled={!r} onClick={() => { setPrinting(false); setTimeout(() => setPrinting(true)); }}><Printer className="me-2 h-4 w-4" />طباعة</Button>
                    </div>
                </header>

                <section className={`items-end gap-4 rounded-2xl border bg-card p-4 md:grid-cols-2 xl:grid-cols-4 ${byMonth ? "hidden" : "grid"}`}>
                    <Field label="من"><Input className={inputClass} type="date" value={from} max={to || undefined} onChange={(e) => setRange([e.target.value, to])} /></Field>
                    <Field label="إلى"><Input className={inputClass} type="date" value={to} min={from || undefined} onChange={(e) => setRange([from, e.target.value])} /></Field>
                    <Field label="الأرض">
                        <select aria-label="الأرض" className={selectClass} value={locationId} onChange={(e) => setLocationId(e.target.value)}>
                            <option value="">كل الأراضي</option>{locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
                        </select>
                    </Field>
                    <Field label="المندوب">
                        <select aria-label="المندوب" className={selectClass} value={repId} onChange={(e) => setRepId(e.target.value)}>
                            <option value="">كل المناديب</option>{reps.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                        </select>
                    </Field>
                    <div className="flex flex-wrap gap-2 md:col-span-2 xl:col-span-4">
                        {PERIODS.map(([label, get]) => { const [a, b] = get(); return <Chip key={label} active={a === from && b === to} onClick={() => setRange([a, b])}>{label}</Chip>; })}
                    </div>
                </section>

                {!valid && <p role="alert" className="rounded-xl bg-destructive/10 p-3 text-sm font-semibold text-destructive">تاريخ البداية لازم يكون قبل النهاية.</p>}
                {reportQ.isError && (
                    <div role="alert" className="flex items-center justify-between gap-3 rounded-xl bg-destructive/10 p-3 text-sm font-semibold text-destructive">
                        تعذر تحميل التقرير.<Button size="sm" variant="outline" onClick={() => reportQ.refetch()}>إعادة المحاولة</Button>
                    </div>
                )}
                {!view && reportQ.isLoading && <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{Array.from({ length: 8 }, (_, i) => <div key={i} className="h-28 animate-pulse rounded-2xl bg-muted motion-reduce:animate-none" />)}</div>}

                {view && (
                    <Tabs value={tab} onValueChange={setTab} dir="rtl" className={`space-y-4 transition-opacity ${reportQ.isPlaceholderData ? "opacity-60" : ""}`}>
                        <TabsList className="h-auto flex-wrap justify-start gap-1 p-1">
                            {Object.entries(view).map(([key, s]) => <TabsTrigger key={key} value={key} className="h-10 px-4">{s.title}</TabsTrigger>)}
                        </TabsList>
                        {r!.truncated && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">القوائم بتعرض أحدث 2000 عملية. الإجماليات فوق كاملة؛ قلل الفترة لو محتاج كل التفاصيل.</p>}
                        {Object.entries(view).map(([key, s]) => <TabsContent key={key} value={key}>{s.body}</TabsContent>)}
                    </Tabs>
                )}
            </div>

            <div className="hidden">
                <div ref={printRef} dir="rtl" className="space-y-4 bg-white text-black">
                    {printed && <>
                    <div className="flex justify-between border-b-2 border-black pb-2">
                        <div><p className="text-lg font-black">{company.name}</p><p className="font-bold">تقرير الاستثمار الزراعي: {printed.title}</p></div>
                        <p className="text-sm tabular-nums">من {from} إلى {to}</p>
                    </div>
                    {printed.body}
                    </>}
                </div>
            </div>
            {customer && <CustomerSheet row={customer} onClose={() => setCustomer(null)} onContract={(id, contractTab) => { setCustomer(null); setViewed({ id, tab: contractTab }); }} />}
            {viewed && <Suspense fallback={null}><ContractDetailsDialog key={viewed.id} contractId={viewed.id} initialTab={viewed.tab} onClose={() => setViewed(null)} /></Suspense>}
        </MainLayout>
    );
}
