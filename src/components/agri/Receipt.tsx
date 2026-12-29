    import React from "react";
    import { fmt } from "@/services/agriPayments";
    import { tafqeet } from "./tafqeet";
    import type { Company } from "./printSettings";

    export interface ReceiptData {
        title: string; customer?: string; contract?: string; amount: number; date?: string;
        lines: [string, React.ReactNode][]; stamp?: string;
        /** in = تحصيل من العميل، out = صرف استرجاع للعميل */
        direction?: "in" | "out";
        number?: string | null; cashier?: string | null;
    }

    /** إيصال على ورق: بيتملى وانت بتكتب، ونفسه اللي بيتطبع */
    export default function Receipt({ data, company, copy }: { data: ReceiptData; company?: Company; copy?: string }) {
        const out = data.direction === "out";
        return (
            <div dir="rtl" className="relative break-inside-avoid overflow-hidden rounded-xl border border-[#d9cdb8] bg-[#fffdf7] p-4 text-sm text-[#1c2b26] shadow-md print:rounded-none print:bg-white print:shadow-none">
                {company?.name && (
                    <div className="mb-3 flex items-center gap-3 border-b border-[#e8dfcc] pb-3">
                        {company.logo && <img src={company.logo} alt="" className="h-11 w-11 shrink-0 object-contain" />}
                        <div className="min-w-0">
                            <p className="truncate font-extrabold">{company.name}</p>
                            <p className="text-xs text-[#5c655f]">{[company.phone, company.address].filter(Boolean).join("، ")}</p>
                        </div>
                    </div>
                )}
                <div className="flex items-start justify-between gap-2 border-b-2 border-dashed border-[#d9cdb8] pb-2">
                    <div>
                        <p className={`font-extrabold ${out ? "text-[#9A3B26]" : "text-[#0F3D3E]"}`}>{data.title}</p>
                        {data.contract && <p className="text-xs text-[#5c655f]">عقد <bdi dir="ltr">{data.contract}</bdi></p>}
                    </div>
                    <div className="text-end text-xs tabular-nums text-[#5c655f]">
                        {data.number && <p className="font-bold text-[#1c2b26]">رقم <bdi dir="ltr">{data.number}</bdi></p>}
                        {data.date && <p>{data.date}</p>}
                        {copy && <p>{copy}</p>}
                    </div>
                </div>
                <p className="pt-3 text-xs text-[#5c655f]">{out ? "صرفنا إلى" : "استلمنا من"}</p>
                <p className="font-bold">{data.customer ?? "—"}</p>
                <p className={`pt-2 text-4xl font-black tabular-nums ${out ? "text-[#9A3B26]" : "text-[#0F3D3E]"}`}>{fmt(data.amount)}</p>
                <p className="min-h-[2.5rem] text-xs leading-5">{data.amount > 0 ? `فقط ${tafqeet(data.amount)} لا غير` : ""}</p>
                <dl className="mt-2 border-t border-[#e8dfcc] pt-1">
                    {data.lines.map(([k, v]) => (
                        <div key={k} className="flex justify-between gap-3 py-1"><dt className="text-[#5c655f]">{k}</dt><dd className="text-end font-semibold">{v || "—"}</dd></div>
                    ))}
                </dl>
                {company && (
                    <div className="mt-4 grid grid-cols-2 gap-6 pt-6 text-xs text-[#5c655f]">
                        <p className="border-t border-[#b9ae98] pt-1">توقيع {out ? "المستلم" : "العميل"}</p>
                        <p className="border-t border-[#b9ae98] pt-1">أمين الخزنة{data.cashier ? `: ${data.cashier}` : ""}</p>
                    </div>
                )}
                {data.stamp && <span className="absolute bottom-16 end-4 -rotate-12 rounded-lg border-4 border-double border-[#B4432E] px-3 py-1 text-lg font-black text-[#B4432E] opacity-80">{data.stamp}</span>}
            </div>
        );
    }
