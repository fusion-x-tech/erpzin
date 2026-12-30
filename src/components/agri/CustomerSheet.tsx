import React from "react";
import { useQuery } from "@tanstack/react-query";
import { FileText, HandCoins, MessageCircle, Pencil, Phone, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { agriService } from "@/services/AgriService";
import { fmt, METHODS, today, type Method } from "@/services/agriPayments";
import type { ContractTab } from "./ContractDetailsDialog";
import { monthName, reminderLink, type CustomerRow } from "./customerBoard";
import { useCompany } from "./printSettings";
import { Meter, primaryClass } from "./shared";

const STATE = { active: "شغال", refunding: "بيترد للعميل", cancelled: "ملغي" };
const KIND: Record<string, string> = { crops: "قسط محاصيل", services: "قسط خدمات", down_crops: "مقدم محاصيل", down_services: "مقدم خدمات" };

/** ملف العميل: عليه كام، عقوده، وكل فلوس دخلت أو خرجت له */
export default function CustomerSheet({ row: r, onClose, onContract, onEdit }: {
    row: CustomerRow; onClose: () => void; onContract: (id: number, tab: ContractTab) => void; onEdit?: () => void;
}) {
    const company = useCompany();
    const month = today().slice(0, 7);
    const report = useQuery({
        queryKey: ["agri-report", "customer", r.id], enabled: r.contracts.length > 0,
        queryFn: () => agriService.getReport({ from: "2000-01-01", to: today(), customer_id: r.id }),
    });
    const moves = [
        ...(report.data?.collections ?? []).map((x) => ({ ...x, out: false, text: KIND[x.kind ?? ""] ?? "تحصيل" })),
        ...(report.data?.refunds ?? []).map((x) => ({ ...x, out: true, text: "رد للعميل" })),
    ].sort((a, b) => b.date.localeCompare(a.date));

    return (
        <Sheet open onOpenChange={(o) => !o && onClose()}>
            <SheetContent side="left" dir="rtl" className="flex w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-xl [&>button]:text-white">
                <div className="space-y-4 bg-[#0F3D3E] p-5 text-white">
                    <SheetHeader className="space-y-0.5 pe-8 ps-8 text-start sm:text-start">
                        <SheetTitle className="text-xl !text-white">{r.name}</SheetTitle>
                        <SheetDescription className="text-emerald-100"><bdi dir="ltr">{r.phone || "من غير رقم"}</bdi>{r.address ? `، ${r.address}` : ""}</SheetDescription>
                    </SheetHeader>
                    <dl className="grid grid-cols-3 gap-3">
                        {([["إجمالي العقود", r.total], ["دفع", r.paid], [r.refund_due > 0 ? "ليه عندنا" : "متبقي عليه", r.refund_due > 0 ? r.refund_due : r.remaining]] as const).map(([k, v]) => (
                            <div key={k}><dt className="text-xs text-emerald-100">{k}</dt><dd className="text-xl font-black tabular-nums">{fmt(v)}</dd></div>
                        ))}
                    </dl>
                    <Meter value={r.total ? (r.paid / r.total) * 100 : 0} label="نسبة المدفوع" className="h-1.5 !bg-white/20 [&>div]:!bg-[#E0A526]" />
                    <div className="flex flex-wrap gap-2">
                        {r.phone && <Button asChild variant="secondary" className="h-10 rounded-xl"><a href={`tel:${r.phone}`}><Phone className="me-2 h-4 w-4" />اتصال</a></Button>}
                        {r.month_remaining + r.overdue_before > 0.005 && <Button asChild variant="secondary" className="h-10 rounded-xl"><a href={reminderLink(r, month, company.name)} target="_blank" rel="noreferrer"><MessageCircle className="me-2 h-4 w-4" />رسالة تذكير</a></Button>}
                        {onEdit && <Button variant="secondary" className="h-10 rounded-xl" onClick={onEdit}><Pencil className="me-2 h-4 w-4" />تعديل البيانات</Button>}
                    </div>
                </div>

                <div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-5">
                    {r.overdue > 0.005 && <p className="rounded-xl bg-[#FBECE8] p-3 text-sm font-semibold text-[#A23A22] dark:bg-red-950/50 dark:text-red-200">متأخر عليه {fmt(r.overdue)} في {r.overdue_count === 1 ? "قسط واحد" : `${r.overdue_count} أقساط`}، أقدمهم من {r.oldest_due}.</p>}
                    <section className="space-y-2">
                        <h3 className="font-extrabold">العقود</h3>
                        {!r.contracts.length && <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">لسه معملش عقد.</p>}
                        {r.contracts.map((c) => (
                            <div key={c.id} className="space-y-3 rounded-2xl border p-3.5">
                                <div className="flex items-start justify-between gap-3">
                                    <div><p className="font-bold"><bdi dir="ltr">{c.contract_number}</bdi></p><p className="text-xs text-muted-foreground">{STATE[c.state]}{c.state === "active" && c.last_due ? `، آخر قسط ${monthName(c.last_due.slice(0, 7))}` : ""}</p></div>
                                    <div className="text-end"><p className="text-xs text-muted-foreground">متبقي من {fmt(c.grand_total)}</p><p className="text-lg font-black tabular-nums">{fmt(c.remaining)}</p></div>
                                </div>
                                {c.state !== "cancelled" && <Meter value={c.grand_total ? (c.paid / c.grand_total) * 100 : 0} label="نسبة المدفوع من العقد" className="h-1.5" />}
                                <div className="flex flex-wrap gap-2">
                                    {c.state === "active" && c.remaining > 0.005 && <Button className={`h-10 ${primaryClass}`} onClick={() => onContract(c.id, "payments")}><HandCoins className="me-2 h-4 w-4" />تحصيل</Button>}
                                    {c.state === "refunding" && <Button className="h-10 rounded-xl bg-[#9A3B26] font-bold text-white hover:bg-[#7F2F1D]" onClick={() => onContract(c.id, "refund")}><Undo2 className="me-2 h-4 w-4" />أقساط الرد</Button>}
                                    <Button variant="outline" className="h-10 rounded-xl" onClick={() => onContract(c.id, "details")}><FileText className="me-2 h-4 w-4" />تفاصيل العقد</Button>
                                </div>
                            </div>
                        ))}
                    </section>
                    {r.contracts.length > 0 && (
                        <section className="space-y-2">
                            <h3 className="font-extrabold">حركة الفلوس</h3>
                            {report.isLoading ? <div className="h-24 animate-pulse rounded-2xl bg-muted motion-reduce:animate-none" />
                                : report.isError ? <p className="text-sm text-destructive">تعذر تحميل الحركات.</p>
                                    : !moves.length ? <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">مفيش فلوس اتسجلت لسه.</p>
                                        : (
                                            <ul className="divide-y rounded-2xl border">
                                                {moves.map((m) => (
                                                    <li key={m.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm">
                                                        <div><p className="font-semibold">{m.text}</p><p className="text-xs text-muted-foreground">{m.date}، {METHODS[m.method as Method] ?? "—"}، {m.out ? "سند" : "إيصال"} <bdi dir="ltr">{m.receipt_number ?? "—"}</bdi></p></div>
                                                        <b className={`tabular-nums ${m.out ? "text-[#9A3B26] dark:text-[#E9A08D]" : "text-[#1F6B43] dark:text-emerald-300"}`} dir="ltr">{m.out ? "-" : "+"}{fmt(m.amount)}</b>
                                                    </li>
                                                ))}
                                            </ul>
                                        )}
                        </section>
                    )}
                    {r.notes && <section className="space-y-1"><h3 className="font-extrabold">ملاحظات</h3><p className="whitespace-pre-line text-sm text-muted-foreground">{r.notes}</p></section>}
                </div>
            </SheetContent>
        </Sheet>
    );
}
