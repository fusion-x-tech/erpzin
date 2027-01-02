import React from "react";
import { fmt, today } from "@/services/agriPayments";
import type { CollectionRow } from "./landReturn";

const sum = (rows: CollectionRow[], key: "before" | "after") => rows.reduce((s, r) => s + Math.round(r[key] * 100), 0) / 100;

/** اللي العميل لسه هيدفعه. compare بيعرض القيمة قبل الارتجاع جنب الجديدة */
export default function CollectionSchedule({ rows, compare = false, title }: { rows: CollectionRow[]; compare?: boolean; title: string }) {
    const cell = "px-3 py-2";
    return (
        <section className="overflow-hidden rounded-2xl border">
            <h3 className="flex flex-wrap items-center justify-between gap-2 bg-muted/50 px-4 py-3 text-sm font-bold"><span>{title}</span><span className="tabular-nums">{fmt(sum(rows, "after"))}</span></h3>
            {!rows.length ? <p className="p-4 text-sm text-muted-foreground">مفيش أقساط باقية على العميل.</p> : (
                <div className="max-h-80 overflow-y-auto">
                    <table className="w-full text-sm tabular-nums">
                        <thead className="sticky top-0 bg-background text-xs text-muted-foreground">
                            <tr className="border-y">{["التاريخ", "القسط", ...(compare ? ["كان"] : []), compare ? "هيبقى" : "المطلوب"].map((h) => <th key={h} className={`${cell} text-start font-semibold`}>{h}</th>)}</tr>
                        </thead>
                        <tbody className="divide-y">
                            {rows.map((r) => (
                                <tr key={r.id}>
                                    <td className={`${cell} whitespace-nowrap`}>{r.due_date}{r.due_date < today() && <span className="ms-2 text-xs font-bold text-[#9A3B26] dark:text-[#E9A08D]">متأخر</span>}</td>
                                    <td className={cell}>{r.type === "services" ? "خدمات" : "محاصيل"}</td>
                                    {compare && <td className={`${cell} text-muted-foreground`}>{r.after === r.before ? fmt(r.before) : <s>{fmt(r.before)}</s>}</td>}
                                    <td className={`${cell} font-bold`}>{r.after > 0 ? fmt(r.after) : "اتلغى"}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </section>
    );
}
