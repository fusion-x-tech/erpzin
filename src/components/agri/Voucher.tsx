import React from "react";
import { fmt } from "@/services/agriPayments";
import type { ReceiptData } from "./Receipt";
import { Letterhead, Sheet } from "./printKit";
import type { Company, Ink } from "./printSettings";
import { tafqeet } from "./tafqeet";

const Blank = ({ children, className = "" }: { children: React.ReactNode; className?: string }) => (
    <span className={`min-w-0 flex-1 border-b border-dotted border-[#17211C] px-[.4em] font-bold ${className}`}>{children}</span>
);

/** سند قبض أو صرف على نص A4 بالعرض (نفس مقاس A5) */
export default function Voucher({ data, company, ink, copy }: { data: ReceiptData; company: Company; ink?: Ink; copy?: string }) {
    const out = data.direction === "out";
    const [about, ...details] = data.lines;
    return (
        <Sheet ink={ink} fontSize="12.5px" className="flex h-[126mm] break-inside-avoid flex-col">
            <Letterhead company={company} aside={copy && <p className="font-bold text-[color:var(--ink)]">{copy}</p>} />
            <div className="mt-[1em] flex items-stretch justify-between gap-[1em]">
                <div className="self-center text-[.95em]">
                    <p>رقم السند <bdi dir="ltr" className="font-extrabold">{data.number ?? "—"}</bdi></p>
                    <p>التاريخ <b className="tabular-nums">{String(data.date ?? "").slice(0, 10) || "—"}</b></p>
                </div>
                <h1 className="self-center text-center text-[1.75em] font-extrabold leading-tight !text-[color:var(--ink)]">
                    {out ? "سند صرف" : "سند قبض"}
                    <span className="block text-[.5em] font-semibold text-[color:var(--soft)]">{data.title}</span>
                </h1>
                <div className="min-w-[11em] border-2 border-[color:var(--ink)] text-center">
                    <p className="bg-[color:var(--ink)] py-[.15em] text-[.85em] font-bold text-[color:var(--on-ink)]">المبلغ</p>
                    <p className="px-[.6em] py-[.15em] text-[1.9em] font-extrabold leading-snug tabular-nums">{fmt(data.amount)}</p>
                </div>
            </div>

            <div className="mt-[1.1em] space-y-[.85em] text-[1.08em]">
                <p className="flex items-end gap-[.6em]">{out ? "صرفنا إلى السيد" : "استلمنا من السيد"} <Blank>{data.customer ?? "—"}</Blank></p>
                <p className="flex items-end gap-[.6em]">مبلغ وقدره <Blank>{data.amount > 0 ? `فقط ${tafqeet(data.amount)} لا غير` : "—"}</Blank></p>
                <p className="flex items-end gap-[.6em]">وذلك عن <Blank>{about?.[1]}{data.contract && <> من العقد رقم <bdi dir="ltr">{data.contract}</bdi></>}</Blank></p>
            </div>

            {details.length > 0 && (
                <dl className="mt-[1.1em] flex flex-wrap gap-x-[2em] gap-y-[.3em] bg-[color:var(--tint)] px-[.9em] py-[.55em]">
                    {details.map(([k, v]) => <div key={k} className="flex gap-[.5em]"><dt className="text-[color:var(--soft)]">{k}</dt><dd className="font-bold">{v || "—"}</dd></div>)}
                </dl>
            )}

            <div className="mt-auto grid grid-cols-3 gap-[2.5em] pb-[.4em] text-center">
                {[[out ? "المستلم" : "العميل", data.customer], ["أمين الخزنة", data.cashier], ["ختم الشركة", ""]].map(([k, v]) => (
                    <div key={k as string}><p className="h-[1.6em] font-semibold">{v}</p><p className="border-t border-[#17211C] pt-[.25em] text-[color:var(--soft)]">{k}</p></div>
                ))}
            </div>
        </Sheet>
    );
}
