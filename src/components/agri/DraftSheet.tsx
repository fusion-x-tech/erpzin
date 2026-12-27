import React from "react";
import { fmt, num } from "@/services/agriPayments";
import LandMap from "./LandMap";
import { tafqeet } from "./tafqeet";

/** مسودة العقد: بتتكتب قدامك وانت بتملا الخطوات */
export default function DraftSheet({ customer, start, plots, cropsTotal, servicesTotal, down }: {
    customer?: string; start: string; cropsTotal: number; servicesTotal: number; down: number;
    plots: { number: string; feddan: string; location?: string; crops: string[] }[];
}) {
    const total = cropsTotal + servicesTotal;
    const blank = <span className="inline-block w-24 border-b border-dashed border-[#b9ad95] align-middle" />;
    return (
        <aside className="hidden w-80 shrink-0 overflow-y-auto border-s bg-muted/40 p-4 xl:block">
            <div className="rounded-lg border border-[#d9cdb8] bg-[#fffdf7] p-4 text-sm leading-7 text-[#1c2b26] shadow-md">
                <p className="border-b-2 border-[#0F3D3E] pb-2 text-center text-base font-black text-[#0F3D3E]">عقد استثمار زراعي</p>
                <p className="pt-2">المستثمر: {customer ? <b>{customer}</b> : blank}</p>
                <p>يبدأ من: {start ? <b className="tabular-nums">{start}</b> : blank}</p>
                <div className="my-2">
                    <LandMap className="h-32" parcels={plots.map((p, i) => ({ key: i, label: p.number || `${i + 1}`, area: num(p.feddan) }))} />
                </div>
                {plots.filter((p) => num(p.feddan) > 0).map((p, i) => (
                    <p key={i} className="text-xs leading-6">قطعة {p.number || "—"} في {p.location ?? "—"}، {fmt(p.feddan)} فدان{p.crops.length ? ` (${p.crops.join("، ")})` : ""}</p>
                ))}
                <dl className="mt-2 border-t border-[#e8dfcc] pt-2">
                    {([["المحاصيل", cropsTotal], ["الخدمات", servicesTotal], ["المقدم", down], ["يتقسط", Math.max(total - down, 0)]] as const).map(([k, v]) => (
                        <div key={k} className="flex justify-between"><dt className="text-[#6b746f]">{k}</dt><dd className="font-bold tabular-nums">{fmt(v)}</dd></div>
                    ))}
                </dl>
                <p className="mt-2 border-t-2 border-[#0F3D3E] pt-2 text-2xl font-black tabular-nums text-[#0F3D3E]">{fmt(total)}</p>
                {total > 0 && <p className="text-xs leading-5">فقط {tafqeet(total)} لا غير</p>}
            </div>
        </aside>
    );
}