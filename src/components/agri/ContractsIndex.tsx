import React, { useState } from "react";
import {
    AlertTriangle, ArrowUpLeft, CalendarClock, CheckCircle2, ChevronLeft, ChevronRight,
    FileText, LayoutGrid, List, Plus, Search, Undo2, Wallet, X,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Empty } from "@/components/agri/shared";
import { fmt, num, today } from "@/services/agriPayments";

export type Status = "all" | "active" | "refunding" | "cancelled";

const TABS: { value: Status; label: string }[] = [
    { value: "all", label: "كل العقود" },
    { value: "active", label: "النشطة" },
    { value: "refunding", label: "تحت الاسترجاع" },
    { value: "cancelled", label: "الملغية" },
];

const TONES = {
    ok: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
    done: "bg-sky-50 text-sky-700 ring-sky-600/20",
    late: "bg-red-50 text-red-700 ring-red-600/20",
    refund: "bg-amber-50 text-amber-800 ring-amber-600/25",
    off: "bg-slate-100 text-slate-600 ring-slate-500/20",
};

/** كل الأرقام المعروضة لصف العقد، محسوبة مرة واحدة للجدول والموبايل */
function describe(c: any) {
    const total = num(c.grand_total);
    const collected = num(c.net_paid_amount);
    const active = c.status === "active";
    const collecting = active && !c.refund_plan?.closes_contract;

    const open = collecting
        ? (c.installments ?? [])
            .filter((i: any) => !["paid", "cancelled"].includes(i.status) && num(i.remaining) > 0.005)
            .sort((a: any, b: any) => String(a.due_date).localeCompare(String(b.due_date)))
        : [];

    // موعد السداد المتفق عليه بيأجل اعتبار القسط متأخر
    const lateCount = open.filter(
        (i: any) => String(i.promised_at || i.due_date).slice(0, 10) < today()
    ).length;

    const next = open[0];

    const badge = !active
        ? { text: "ملغي", tone: TONES.off }
        : c.refund_plan?.open
            ? { text: "استرجاع", tone: TONES.refund }
            : lateCount > 0
                ? { text: lateCount === 1 ? "قسط متأخر" : `${lateCount} أقساط متأخرة`, tone: TONES.late }
                : total > 0 && num(c.remaining_amount) <= 0.005 && !c.refund_plan
                    ? { text: "مسدد بالكامل", tone: TONES.done }
                    : { text: "منتظم", tone: TONES.ok };

    // بيانات مساحة الأرض
    const landTotal = num(c.land_total_feddan);
    const landReturned = num(c.land_returned_feddan);
    const landStatus = c.land_status ?? null;

    return {
        total,
        collected,
        remaining: num(c.remaining_amount),
        percent: total > 0
            ? Math.min(100, Math.max(0, Math.round((collected / total) * 100)))
            : 0,
        next,
        nextLate: !!next && String(next.promised_at || next.due_date).slice(0, 10) < today(),
        refundDue: c.refund_plan?.open ? num(c.refund_plan.remaining) : 0,
        badge,
        active,
        name: c.customer?.name || "عميل غير محدد",

        // مساحة الأرض
        landTotal,
        landReturned,
        landStatus,
    };
}

function Badge({ badge }: { badge: { text: string; tone: string } }) {
    return (
        <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold ring-1 ring-inset ${badge.tone}`}>
            <span className="h-1.5 w-1.5 rounded-full bg-current" />
            {badge.text}
        </span>
    );
}

function Progress({
    percent,
    collected,
    active,
}: {
    percent: number;
    collected: number;
    active: boolean;
}) {
    return (
        <div>
            <div className="mb-1.5 flex items-baseline justify-between gap-3 text-xs tabular-nums">
                <span className="font-bold text-slate-700">{fmt(collected)}</span>
                <span className="text-slate-400">{percent}%</span>
            </div>

            <div
                className="h-1.5 overflow-hidden rounded-full bg-slate-100"
                role="progressbar"
                aria-label="نسبة التحصيل"
                aria-valuenow={percent}
                aria-valuemin={0}
                aria-valuemax={100}
            >
                <div
                    className={`h-full rounded-full ${active ? "bg-[#2F7D4F]" : "bg-slate-300"}`}
                    style={{ width: `${percent}%` }}
                />
            </div>
        </div>
    );
}

function NextDue({ row }: { row: ReturnType<typeof describe> }) {
    if (row.refundDue > 0) {
        return (
            <div>
                <p className="font-bold tabular-nums text-amber-800">{fmt(row.refundDue)}</p>
                <p className="mt-0.5 text-xs text-slate-400">مستحق للعميل</p>
            </div>
        );
    }

    if (!row.next) return <span className="text-slate-300">—</span>;

    return (
        <div>
            <p className={`font-bold tabular-nums ${row.nextLate ? "text-red-600" : "text-slate-700"}`}>
                {fmt(row.next.remaining)}
            </p>

            <p className={`mt-0.5 text-xs tabular-nums ${row.nextLate ? "text-red-500" : "text-slate-400"}`}>
                <bdi dir="ltr">{row.next.due_date}</bdi>
            </p>
        </div>
    );
}

/** بيانات العميل ورقم العقد ومساحة الأرض */
function Customer({
    contract,
    row,
}: {
    contract: any;
    row: ReturnType<typeof describe>;
}) {
    return (
        <div className="flex min-w-0 items-center gap-3">
            <span
                aria-hidden
                className={`grid h-10 w-10 shrink-0 place-items-center rounded-full text-sm font-black ${row.active
                    ? "bg-[#EAF3ED] text-[#174C3C]"
                    : "bg-slate-100 text-slate-500"
                    }`}
            >
                {row.name.trim().charAt(0)}
            </span>

            <div className="min-w-0">
                <p className="truncate font-extrabold text-slate-800">
                    {row.name}
                </p>

                <p className="mt-0.5 truncate text-xs text-slate-400">
                    <bdi dir="ltr">{contract.contract_number}</bdi>

                    {contract.customer?.phone && (
                        <>
                            {" · "}
                            <bdi dir="ltr">{contract.customer.phone}</bdi>
                        </>
                    )}
                </p>

                {/* مساحة الأرض والاسترجاع */}
                {row.landTotal > 0 && (
                    <p className="mt-1 truncate text-[11px] font-semibold text-slate-500">
                        <span className="text-slate-400">مساحة الأرض: </span>

                        <bdi dir="ltr">
                            {row.landReturned > 0
                                ? `${row.landReturned.toLocaleString("en-US")} من أصل ${row.landTotal.toLocaleString("en-US")}`
                                : row.landTotal.toLocaleString("en-US")}
                        </bdi>

                        {" فدان"}

                        {row.landStatus === "partial" && (
                            <span className="text-amber-700">
                                {" · استرجاع جزئي"}
                            </span>
                        )}

                        {row.landStatus === "full" && (
                            <span className="text-emerald-700">
                                {" · مسترجع بالكامل"}
                            </span>
                        )}
                    </p>
                )}
            </div>
        </div>
    );
}

/** دايرة نسبة التحصيل */
function Ring({
    percent,
    active,
}: {
    percent: number;
    active: boolean;
}) {
    return (
        <div
            className="relative h-[76px] w-[76px] shrink-0"
            role="progressbar"
            aria-label="نسبة التحصيل"
            aria-valuenow={percent}
            aria-valuemin={0}
            aria-valuemax={100}
        >
            <svg viewBox="0 0 36 36" className="h-full w-full -rotate-90">
                <circle
                    cx="18"
                    cy="18"
                    r="15.9155"
                    fill="none"
                    strokeWidth="3.2"
                    className="stroke-slate-100"
                />

                {percent > 0 && (
                    <circle
                        cx="18"
                        cy="18"
                        r="15.9155"
                        fill="none"
                        strokeWidth="3.2"
                        strokeLinecap="round"
                        strokeDasharray={`${percent} 100`}
                        className={active ? "stroke-[#2F8F5B]" : "stroke-slate-300"}
                    />
                )}
            </svg>

            <span className="absolute inset-0 grid place-items-center text-sm font-black tabular-nums text-slate-800">
                {percent}%
            </span>
        </div>
    );
}

function ContractCard({
    contract,
    onOpen,
}: {
    contract: any;
    onOpen: (c: any) => void;
}) {
    const row = describe(contract);

    const days = row.next
        ? Math.round((Date.parse(row.next.due_date) - Date.parse(today())) / 86400000)
        : 0;

    const foot = row.refundDue > 0
        ? {
            icon: Undo2,
            label: "مستحق للعميل",
            note: "استرجاع",
            amount: row.refundDue,
            tone: "bg-amber-50 text-amber-900",
        }
        : row.next
            ? {
                icon: row.nextLate ? AlertTriangle : CalendarClock,
                label: row.nextLate ? "قسط متأخر" : "القسط القادم",
                note: days < 0
                    ? `من ${-days} يوم`
                    : days === 0
                        ? "النهارده"
                        : `بعد ${days} يوم`,
                amount: num(row.next.remaining),
                tone: row.nextLate
                    ? "bg-red-50 text-red-800"
                    : "bg-[#F2F7F4] text-[#174C3C]",
            }
            : {
                icon: CheckCircle2,
                label: row.active ? "مفيش أقساط مطلوبة" : "العقد ملغي",
                note: "",
                amount: null,
                tone: "bg-slate-50 text-slate-500",
            };

    const Icon = foot.icon;

    return (
        <button
            type="button"
            onClick={() => onOpen(contract)}
            className="group flex h-full w-full flex-col rounded-3xl border border-slate-200/70 bg-white p-2 text-start shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition duration-200 hover:-translate-y-1 hover:border-[#174C3C]/25 hover:shadow-[0_18px_40px_-18px_rgba(23,76,60,0.35)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5B64D] motion-reduce:transform-none"
        >
            <div className="w-full space-y-5 p-3">
                <div className="flex items-start justify-between gap-2">
                    <Customer contract={contract} row={row} />

                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-slate-50 text-slate-400 transition-colors group-hover:bg-[#174C3C] group-hover:text-white">
                        <ArrowUpLeft className="h-4 w-4" />
                    </span>
                </div>

                <div className="flex items-center justify-between gap-4">
                    <div className="min-w-0">
                        <p className="text-xs text-slate-400">
                            المتبقي على العميل
                        </p>

                        <p className="mt-1 truncate text-[28px] font-black leading-none tracking-tight tabular-nums text-slate-900">
                            {fmt(row.remaining)}
                        </p>

                        <p className="mt-2.5 text-xs tabular-nums text-slate-500">
                            محصل <b className="text-slate-700">{fmt(row.collected)}</b> من {fmt(row.total)}
                        </p>
                    </div>

                    <Ring percent={row.percent} active={row.active} />
                </div>

                <Badge badge={row.badge} />
            </div>

            <div className={`mt-auto flex w-full items-center gap-3 rounded-2xl px-3 py-3 ${foot.tone}`}>
                <Icon className="h-5 w-5 shrink-0" />

                <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold">{foot.label}</p>

                    {foot.amount !== null && (
                        <p className="mt-0.5 text-[11px] tabular-nums opacity-70">
                            {row.refundDue === 0 && row.next && (
                                <>
                                    <bdi dir="ltr">{row.next.due_date}</bdi>
                                    {" · "}
                                </>
                            )}
                            {foot.note}
                        </p>
                    )}
                </div>

                {foot.amount !== null && (
                    <span className="text-base font-black tabular-nums">
                        {fmt(foot.amount)}
                    </span>
                )}
            </div>
        </button>
    );
}

/** ملخص التحصيل لكل العقود (من agri/summary) */
function Stats({ summary }: { summary: any }) {
    const small = [
        {
            label: "أقساط متأخرة",
            value: fmt(summary.overdue?.amount),
            note: `${summary.overdue?.count ?? 0} قسط`,
            icon: AlertTriangle,
            tone: "bg-red-50 text-red-600",
        },
        {
            label: "مستحق خلال 30 يوم",
            value: fmt(summary.soon?.amount),
            note: `${summary.soon?.count ?? 0} قسط`,
            icon: CalendarClock,
            tone: "bg-blue-50 text-blue-600",
        },
        {
            label: "العقود النشطة",
            value: String(summary.active_contracts ?? 0),
            note: "عقد جاري",
            icon: FileText,
            tone: "bg-[#EAF3ED] text-[#174C3C]",
        },
    ];

    return (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-[1.35fr_1fr_1fr_1fr]">
            <div className="relative col-span-2 overflow-hidden rounded-3xl bg-gradient-to-bl from-[#1D5E49] to-[#0F3328] p-5 text-white lg:col-span-1">
                <div
                    aria-hidden
                    className="pointer-events-none absolute -bottom-16 -left-10 h-44 w-44 rounded-full bg-[#E5B64D]/20 blur-2xl"
                />

                <div className="flex items-center justify-between text-emerald-100">
                    <span className="text-sm">إجمالي المطلوب تحصيله</span>
                    <Wallet className="h-5 w-5 text-[#E5B64D]" />
                </div>

                <p className="mt-3 text-3xl font-black tabular-nums">
                    {fmt(summary.outstanding?.amount)}
                </p>

                <p className="mt-1 text-xs text-emerald-100/70">
                    {summary.outstanding?.count ?? 0} قسط متبقٍ
                </p>
            </div>

            {small.map(({ label, value, note, icon: Icon, tone }, i) => (
                <div
                    key={label}
                    className={`rounded-3xl border border-slate-200/70 bg-white p-4 sm:p-5 ${i === 2 ? "col-span-2 lg:col-span-1" : ""
                        }`}
                >
                    <div className="flex items-start justify-between gap-2">
                        <span className="text-xs text-slate-500 sm:text-sm">
                            {label}
                        </span>

                        <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${tone}`}>
                            <Icon className="h-4 w-4" />
                        </span>
                    </div>

                    <p className="mt-2 text-2xl font-black tabular-nums text-slate-900">
                        {value}
                    </p>

                    <p className="mt-1 text-xs text-slate-400">
                        {note}
                    </p>
                </div>
            ))}
        </div>
    );
}

const VIEW_KEY = "agri-contracts-view";

function useView() {
    const [view, setView] = useState<"cards" | "table">(() => {
        try {
            return localStorage.getItem(VIEW_KEY) === "table" ? "table" : "cards";
        } catch {
            return "cards";
        }
    });

    const change = (next: "cards" | "table") => {
        setView(next);

        try {
            localStorage.setItem(VIEW_KEY, next);
        } catch {
            /* التخزين مقفول: الاختيار يفضل للزيارة دي بس */
        }
    };

    return [view, change] as const;
}

interface Props {
    summary?: any;
    contracts: any[];
    pagination?: {
        current_page: number;
        last_page: number;
        total: number;
        per_page?: number;
    };
    loading: boolean;
    fetching: boolean;
    success: boolean;
    search: string;
    status: Status;
    page: number;
    onSearch: (value: string) => void;
    onStatus: (value: Status) => void;
    onPage: (page: number) => void;
    onOpen: (contract: any) => void;
    onCreate?: () => void;
}

export default function ContractsIndex({
    summary,
    contracts,
    pagination,
    loading,
    fetching,
    success,
    search,
    status,
    page,
    onSearch,
    onStatus,
    onPage,
    onOpen,
    onCreate,
}: Props) {
    const [view, setView] = useView();

    const table = view === "table";
    const filtered = !!search || status !== "all";
    const total = pagination?.total ?? contracts.length;

    const from = pagination?.per_page
        ? (pagination.current_page - 1) * pagination.per_page + 1
        : 1;

    return (
        <div className="space-y-4">
            {summary && <Stats summary={summary} />}

            {/* شريط الأدوات */}
            <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/70 bg-white p-2 lg:flex-row lg:items-center lg:justify-between">
                <div
                    role="group"
                    aria-label="حالة العقد"
                    className="flex gap-1 overflow-x-auto"
                >
                    {TABS.map((tab) => {
                        const on = status === tab.value;

                        return (
                            <button
                                key={tab.value}
                                type="button"
                                aria-pressed={on}
                                onClick={() => onStatus(tab.value)}
                                className={`flex h-10 items-center gap-2 whitespace-nowrap rounded-xl px-4 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#E5B64D] ${on
                                    ? "bg-[#174C3C] text-white"
                                    : "text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                                    }`}
                            >
                                {tab.label}

                                {on && success && (
                                    <span className="rounded-md bg-white/15 px-1.5 py-0.5 text-[11px] tabular-nums">
                                        {total}
                                    </span>
                                )}
                            </button>
                        );
                    })}
                </div>

                <div className="flex items-center gap-2">
                    <div className="relative flex-1 lg:w-80 lg:flex-none">
                        <Search className="pointer-events-none absolute start-3 top-3 h-4 w-4 text-slate-400" />

                        <input
                            aria-label="بحث في العقود"
                            value={search}
                            onChange={(e) => onSearch(e.target.value)}
                            placeholder="ابحث برقم العقد أو اسم العميل"
                            className="h-10 w-full rounded-xl border border-transparent bg-slate-100 pe-9 ps-9 text-sm outline-none transition-colors focus:border-[#2F7D4F] focus:bg-white focus:ring-2 focus:ring-[#2F7D4F]/15"
                        />

                        {search && (
                            <button
                                type="button"
                                aria-label="مسح البحث"
                                onClick={() => onSearch("")}
                                className="absolute end-1 top-1 grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:text-slate-700"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        )}
                    </div>

                    <div
                        role="group"
                        aria-label="طريقة العرض"
                        className="hidden rounded-xl bg-slate-100 p-1 xl:flex"
                    >
                        {([
                            ["cards", "كروت", LayoutGrid],
                            ["table", "جدول", List],
                        ] as const).map(([key, label, Icon]) => (
                            <button
                                key={key}
                                type="button"
                                aria-label={label}
                                title={label}
                                aria-pressed={view === key}
                                onClick={() => setView(key)}
                                className={`grid h-8 w-9 place-items-center rounded-lg ${view === key
                                    ? "bg-white text-[#174C3C] shadow-sm"
                                    : "text-slate-400"
                                    }`}
                            >
                                <Icon className="h-4 w-4" />
                            </button>
                        ))}
                    </div>
                </div>
            </div>

            {loading && (
                <div
                    className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"
                    aria-label="جاري التحميل"
                >
                    {[1, 2, 3].map((i) => (
                        <div
                            key={i}
                            className="h-72 animate-pulse rounded-3xl bg-slate-200/60 motion-reduce:animate-none"
                        />
                    ))}
                </div>
            )}

            {success && contracts.length === 0 && (
                <div className="rounded-3xl border border-slate-200/70 bg-white p-6">
                    <Empty
                        icon={FileText}
                        title={filtered ? "لا توجد نتائج مطابقة" : "لا توجد عقود حتى الآن"}
                        text={
                            filtered
                                ? "جرب تغيير كلمة البحث أو حالة العقد."
                                : "ابدأ بإنشاء أول عقد استثمار زراعي."
                        }
                        action={
                            !filtered && onCreate ? (
                                <Button
                                    className="bg-[#174C3C] text-white hover:bg-[#103B2F]"
                                    onClick={onCreate}
                                >
                                    <Plus className="me-2 h-4 w-4" />
                                    إنشاء أول عقد
                                </Button>
                            ) : undefined
                        }
                    />
                </div>
            )}

            {contracts.length > 0 && (
                <div className={`transition-opacity ${fetching ? "opacity-60" : ""}`}>
                    {/* الشاشات الكبيرة: جدول بأعمدة ثابتة */}
                    {table && (
                        <div className="hidden overflow-hidden rounded-2xl border border-slate-200/70 bg-white xl:block">
                            <table className="w-full table-fixed text-sm">
                                <colgroup>
                                    <col />
                                    <col className="hidden w-[9%] 2xl:table-column" />
                                    <col className="w-[11%]" />
                                    <col className="w-[17%]" />
                                    <col className="w-[11%]" />
                                    <col className="w-[12%]" />
                                    <col className="w-[13%]" />
                                    <col className="w-12" />
                                </colgroup>

                                <thead>
                                    <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
                                        <th scope="col" className="px-5 py-3 text-start font-bold">
                                            العميل / العقد
                                        </th>

                                        <th scope="col" className="hidden px-3 py-3 text-start font-bold 2xl:table-cell">
                                            تاريخ البداية
                                        </th>

                                        <th scope="col" className="px-3 py-3 text-start font-bold">
                                            قيمة العقد
                                        </th>

                                        <th scope="col" className="px-3 py-3 text-start font-bold">
                                            المحصل
                                        </th>

                                        <th scope="col" className="px-3 py-3 text-start font-bold">
                                            المتبقي
                                        </th>

                                        <th scope="col" className="px-3 py-3 text-start font-bold">
                                            القسط القادم
                                        </th>

                                        <th scope="col" className="px-3 py-3 text-start font-bold">
                                            الحالة
                                        </th>

                                        <th scope="col">
                                            <span className="sr-only">فتح</span>
                                        </th>
                                    </tr>
                                </thead>

                                <tbody className="divide-y divide-slate-100">
                                    {contracts.map((c) => {
                                        const row = describe(c);

                                        return (
                                            <tr
                                                key={c.id}
                                                onClick={() => onOpen(c)}
                                                className="group cursor-pointer transition-colors hover:bg-[#F7FAF8]"
                                            >
                                                <td className="px-5 py-3.5">
                                                    <Customer contract={c} row={row} />
                                                </td>

                                                <td className="hidden px-3 py-3.5 text-xs tabular-nums text-slate-500 2xl:table-cell">
                                                    <bdi dir="ltr">{c.start_date || "—"}</bdi>
                                                </td>

                                                <td className="px-3 py-3.5 font-bold tabular-nums text-slate-700">
                                                    {fmt(row.total)}
                                                </td>

                                                <td className="px-3 py-3.5">
                                                    <div className="max-w-52">
                                                        <Progress
                                                            percent={row.percent}
                                                            collected={row.collected}
                                                            active={row.active}
                                                        />
                                                    </div>
                                                </td>

                                                <td className="px-3 py-3.5 text-base font-black tabular-nums text-slate-900">
                                                    {fmt(row.remaining)}
                                                </td>

                                                <td className="px-3 py-3.5">
                                                    <NextDue row={row} />
                                                </td>

                                                <td className="px-3 py-3.5">
                                                    <Badge badge={row.badge} />
                                                </td>

                                                <td className="pe-4">
                                                    <button
                                                        type="button"
                                                        aria-label={`فتح عقد ${row.name}`}
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            onOpen(c);
                                                        }}
                                                        className="grid h-8 w-8 place-items-center rounded-lg text-slate-300 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5B64D] group-hover:bg-[#174C3C] group-hover:text-white"
                                                    >
                                                        <ChevronLeft className="h-4 w-4" />
                                                    </button>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}

                    {/* الكروت: العرض الأساسي، وعلى الشاشات الصغيرة دايماً */}
                    <ul
                        className={`grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3 ${table ? "xl:hidden" : ""
                            }`}
                    >
                        {contracts.map((c) => (
                            <li key={c.id} className="min-w-0">
                                <ContractCard contract={c} onOpen={onOpen} />
                            </li>
                        ))}
                    </ul>
                </div>
            )}

            {pagination && contracts.length > 0 && (
                <footer className="flex flex-wrap items-center justify-between gap-3 px-1 py-2 text-xs text-slate-500">
                    <span className="tabular-nums">
                        عرض {from} - {from + contracts.length - 1} من {total} عقد
                    </span>

                    {pagination.last_page > 1 && (
                        <nav
                            aria-label="صفحات العقود"
                            className="flex items-center gap-2"
                        >
                            <Button
                                variant="outline"
                                aria-label="السابق"
                                className="h-8 w-8 rounded-lg p-0"
                                disabled={page <= 1 || fetching}
                                onClick={() => onPage(page - 1)}
                            >
                                <ChevronRight className="h-4 w-4" />
                            </Button>

                            <span className="tabular-nums">
                                صفحة {pagination.current_page} من {pagination.last_page}
                            </span>

                            <Button
                                variant="outline"
                                aria-label="التالي"
                                className="h-8 w-8 rounded-lg p-0"
                                disabled={page >= pagination.last_page || fetching}
                                onClick={() => onPage(page + 1)}
                            >
                                <ChevronLeft className="h-4 w-4" />
                            </Button>
                        </nav>
                    )}
                </footer>
            )}
        </div>
    );
}