import React from "react";
import { fmt, num, today } from "@/services/agriPayments";

export const dueDate = (r: any): string => r.promised_at?.slice(0, 10) || r.due_date;
export const isLate = (r: any) => r.status !== "paid" && r.status !== "cancelled" && num(r.remaining) > 0 && dueDate(r) < today();

/** كل قسط حتة من الشريط بحجم قيمته: أخضر اتدفع، أحمر متأخر */
export default function SeasonStrip({ rows, onPick, active, tall }: {
    rows: any[]; onPick?: (r: any) => void; active?: number | null; tall?: boolean;
}) {
    return (
        <span className={`flex w-full gap-[3px] ${tall ? "h-9" : "h-2.5"}`}>
            {[...rows].sort((a, b) => String(a.due_date).localeCompare(String(b.due_date))).map((r) => {
                const paid = num(r.amount) ? Math.min(100, (num(r.paid_amount) / num(r.amount)) * 100) : 0;
                const late = isLate(r);
                const label = `${r.due_date}: ${fmt(r.paid_amount)} من ${fmt(r.amount)}${late ? "، متأخر" : ""}`;
                const Tag: any = onPick ? "button" : "span";
                return (
                    <Tag key={r.id} title={label} {...(onPick ? { type: "button", "aria-label": label, onClick: () => onPick(r) } : {})}
                        className={`relative min-w-[4px] overflow-hidden rounded-[4px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E0A526] ${late ? "bg-[#B4432E]/80" : "bg-muted"} ${active === r.id ? "ring-2 ring-[#E0A526]" : ""}`}
                        style={{ flexGrow: num(r.amount) || 1, flexBasis: 0 }}>
                        <span className="absolute inset-y-0 start-0 block bg-[#2F7D4F]" style={{ width: `${paid}%` }} />
                    </Tag>
                );
            })}
        </span>
    );
}