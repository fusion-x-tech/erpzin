import React from "react";
import { fmt } from "@/services/agriPayments";
import { tafqeet } from "./tafqeet";

export interface ReceiptData {
    title: string; customer?: string; contract?: string; amount: number; date?: string;
    lines: [string, React.ReactNode][]; stamp?: string;
}

/** إيصال على ورق: بيتملى وانت بتكتب، ونفسه اللي بيتطبع */
export default function Receipt({ data }: { data: ReceiptData }) {
    return (
        <div dir="rtl" className="relative overflow-hidden rounded-xl border border-[#d9cdb8] bg-[#fffdf7] p-4 text-sm text-[#1c2b26] shadow-md print:shadow-none">
            <div className="flex items-start justify-between gap-2 border-b-2 border-dashed border-[#d9cdb8] pb-2">
                <div>
                    <p className="font-extrabold text-[#0F3D3E]">{data.title}</p>
                    {data.contract && <p className="text-xs text-[#6b746f]">عقد <bdi dir="ltr">{data.contract}</bdi></p>}
                </div>
                {data.date && <p className="text-xs tabular-nums text-[#6b746f]">{data.date}</p>}
            </div>
            <p className="pt-3 text-xs text-[#6b746f]">استلمنا من</p>
            <p className="font-bold">{data.customer ?? "—"}</p>
            <p className="pt-2 text-4xl font-black tabular-nums text-[#0F3D3E]">{fmt(data.amount)}</p>
            <p className="min-h-[2.5rem] text-xs leading-5">{data.amount > 0 ? `فقط ${tafqeet(data.amount)} لا غير` : ""}</p>
            <dl className="mt-2 border-t border-[#e8dfcc] pt-1">
                {data.lines.map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-3 py-1"><dt className="text-[#6b746f]">{k}</dt><dd className="text-end font-semibold">{v || "—"}</dd></div>
                ))}
            </dl>
            {data.stamp && <span className="absolute bottom-16 end-4 -rotate-12 rounded-lg border-4 border-double border-[#B4432E] px-3 py-1 text-lg font-black text-[#B4432E] opacity-80">{data.stamp}</span>}
        </div>
    );
}