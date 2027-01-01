import React, { useState } from "react";
import { ChevronDown } from "lucide-react";
import type { AgriInstallmentRow, AgriVoucher, InstallmentSide } from "@/services/AgriService";
import { fmt, METHODS, type Method } from "@/services/agriPayments";
import { arabicDate } from "./DateField";

export const TYPES: Record<AgriInstallmentRow["type"], string> = { crops: "محاصيل", services: "خدمات", all: "الأرض كلها", plots: "جزء من الأرض", money: "رد مبلغ" };
export const methodName = (method: string) => METHODS[method as Method] ?? method;
export const weekday = (date: string) => new Date(`${date}T00:00:00Z`).toLocaleDateString("ar-EG", { weekday: "long", timeZone: "UTC" });

const BLOCK = { overdue: "bg-red-50 text-red-700", upcoming: "bg-[#EAF3ED] text-[#174C3C]", paid: "bg-slate-100 text-slate-700" };
const TONE = { overdue: "text-red-700", upcoming: "text-slate-700", paid: "text-slate-600" };
const ring = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5B64D]";

/** يوم، يومين، 3 أيام، 11 يوم */
const daysText = (n: number) => (n === 1 ? "يوم" : n === 2 ? "يومين" : n <= 10 ? `${n} أيام` : `${n} يوم`);
function statusText(r: AgriInstallmentRow, side: InstallmentSide) {
    if (r.status === "paid") return side === "refund" ? "اتصرف" : "اتحصل";
    if (r.status === "overdue") return `متأخر ${daysText(-r.days)}`;
    return r.days === 0 ? "النهارده" : r.days === 1 ? "بكرة" : `بعد ${daysText(r.days)}`;
}

/** رقم السند والبنك والشيك في سطر واحد */
const voucherInfo = (v: AgriVoucher) => [
    v.reference && `مرجع ${v.reference}`, v.bank_name, v.cheque_number && `شيك ${v.cheque_number}`, v.cheque_date && `بتاريخ ${arabicDate(v.cheque_date)}`,
].filter(Boolean).join("، ");

function Details({ row: r, side }: { row: AgriInstallmentRow; side: InstallmentSide }) {
    const out = side === "refund";
    const facts: [string, React.ReactNode][] = [
        [out ? "قيمة الدفعة" : "قيمة القسط", fmt(r.amount)],
        ["المتبقي", fmt(r.remaining)],
        ["تاريخ الاستحقاق", r.due_date && arabicDate(r.due_date)],
        ["مؤجل إلى", r.promised_at && arabicDate(r.promised_at)],
        [out ? "الأرض الراجعة" : "الأرض", r.land],
        ["سبب الارتجاع", r.reason],
        ["المندوب", r.representative],
    ];
    return (
        <div className="mx-2 mb-3 grid gap-5 rounded-2xl bg-slate-50 p-4 sm:mx-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
            <dl className="space-y-1.5 text-sm">
                {facts.filter(([, v]) => v).map(([k, v]) => <div key={k} className="flex justify-between gap-4"><dt className="shrink-0 text-slate-500">{k}</dt><dd className="text-end font-semibold text-slate-900">{v}</dd></div>)}
            </dl>
            <div>
                <h4 className="text-sm font-extrabold text-slate-900">{out ? "سندات الصرف" : "إيصالات التحصيل"}</h4>
                {r.vouchers.length === 0 ? <p className="mt-1 text-sm text-slate-500">{out ? "لسه ماتصرفش منها حاجة." : "لسه مادفعش منه حاجة."}</p> : (
                    <ul className="mt-1 divide-y divide-slate-200">
                        {r.vouchers.map((v) => (
                            <li key={v.id} className="flex flex-wrap justify-between gap-x-6 gap-y-1 py-2 text-sm">
                                <span className="min-w-0">
                                    <b className="text-slate-900">{methodName(v.method)}</b> <span className="text-slate-600">سند <bdi dir="ltr">{v.receipt_number ?? "—"}</bdi></span>
                                    {voucherInfo(v) && <span className="block text-xs text-slate-500">{voucherInfo(v)}</span>}
                                    <span className="block text-xs text-slate-500">{[v.date && `${arabicDate(v.date)} ${v.time ?? ""}`.trim(), v.treasury && `خزنة ${v.treasury}`, v.cashier].filter(Boolean).join("، ")}</span>
                                    {v.notes && <span className="block text-xs text-slate-500">{v.notes}</span>}
                                </span>
                                <b className="tabular-nums text-slate-900">{fmt(v.amount)}</b>
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        </div>
    );
}

/** صف قسط أو سند: الضغط بيفتح التفاصيل، والزرار بيفتح العقد */
export default function InstallmentRow({ row: r, side, voucher, onOpen }: {
    row: AgriInstallmentRow; side: InstallmentSide;
    /** الصف ده سند فعلي، فتاريخه ومبلغه بتوع الحركة نفسها */
    voucher: boolean; onOpen: () => void;
}) {
    const [open, setOpen] = useState(false);
    const out = side === "refund";
    const date = (voucher ? r.paid_at : r.due_date) ?? "";
    const v = r.vouchers[0];
    const pending = r.status !== "paid";

    return (
        <>
            <div className="relative flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl px-2 py-3 transition-colors hover:bg-slate-50 sm:px-3 lg:flex-nowrap">
                <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}
                    className={`grid min-w-0 flex-1 basis-full grid-cols-[3.75rem_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 rounded-2xl text-start lg:basis-0 lg:grid-cols-[3.75rem_minmax(0,1.5fr)_minmax(0,1.1fr)_8.5rem_8.5rem_1.25rem] lg:gap-x-4 ${ring}`}>
                    <span className={`flex h-[3.75rem] flex-col items-center justify-center rounded-2xl ${BLOCK[r.status]}`}>
                        <b className="text-xl font-black leading-6 tabular-nums">{Number(date.slice(8)) || "—"}</b>
                        <span className="text-[11px] font-semibold">{date && weekday(date)}</span>
                    </span>
                    <span className="min-w-0">
                        <span className="block truncate font-extrabold text-slate-900">{r.customer_name ?? "عميل غير محدد"}</span>
                        <span className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-slate-500"><bdi dir="ltr">{r.contract_number}</bdi>{r.phone && <bdi dir="ltr">{r.phone}</bdi>}</span>
                    </span>
                    <span className="text-end tabular-nums lg:order-4 lg:text-start">
                        <b className="block text-lg font-black leading-6 text-slate-900">{fmt(pending ? r.remaining : r.paid_amount)}</b>
                        {pending && r.paid_amount > 0 && (
                            <span className="block text-xs text-slate-500">{out ? "اتصرف" : "دفع"} {fmt(r.paid_amount)}
                                <i aria-hidden className="mt-1 block h-1 overflow-hidden rounded-full bg-slate-200"><i className={`block h-full ${out ? "bg-[#9A3B26]" : "bg-[#2F8F5B]"}`} style={{ width: `${(r.paid_amount / r.amount) * 100}%` }} /></i>
                            </span>
                        )}
                    </span>
                    <span className="col-span-2 min-w-0 text-sm lg:order-3 lg:col-span-1">
                        <span className="font-semibold text-slate-800">{TYPES[r.type]}</span>{r.number && <span className="whitespace-nowrap text-slate-500"> ({r.number} من {r.of})</span>}
                        {!voucher && <span className={`block text-xs font-bold lg:hidden ${TONE[r.status]}`}>{statusText(r, side)}</span>}
                        {voucher && v && <span className="block truncate text-xs text-slate-500 lg:hidden">{methodName(v.method)}، سند <bdi dir="ltr">{v.receipt_number ?? "—"}</bdi></span>}
                        {out && r.type === "plots" && <span className="hidden truncate text-xs text-slate-500 lg:block">{r.land}</span>}
                    </span>
                    <span className="hidden min-w-0 text-sm lg:order-5 lg:block">
                        {voucher && v ? <><b className="block text-slate-800">{methodName(v.method)}</b><bdi dir="ltr" className="block truncate text-end text-xs text-slate-500">{v.receipt_number ?? "—"}</bdi></>
                            : <><b className={`block ${TONE[r.status]}`}>{statusText(r, side)}</b>{r.promised_at && pending && <span className="block text-xs text-slate-500">مؤجل إلى {arabicDate(r.promised_at)}</span>}</>}
                    </span>
                    <ChevronDown aria-hidden className={`h-5 w-5 justify-self-end text-slate-400 transition-transform motion-reduce:transition-none lg:order-6 ${open ? "rotate-180" : ""}`} />
                </button>
                <button type="button" onClick={onOpen} className={`h-10 w-full shrink-0 rounded-xl text-sm font-bold transition-colors lg:w-20 ${ring} ${!pending ? "bg-slate-100 text-slate-700 hover:bg-slate-200" : out ? "bg-[#9A3B26] text-white hover:bg-[#7F2F1D]" : "bg-[#174C3C] text-white hover:bg-[#103B2F]"}`}>{!pending ? "العقد" : out ? "صرف" : "تحصيل"}</button>
            </div>
            {open && <Details row={r} side={side} />}
        </>
    );
}