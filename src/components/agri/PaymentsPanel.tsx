import React, { useEffect, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { CalendarClock, Check, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { apiErrorMessage } from "@/services/AgriService";
import PaymentMethodFields from "./PaymentMethodFields";
import RescheduleForm from "./RescheduleForm";
import Receipt, { type ReceiptData } from "./Receipt";
import SeasonStrip, { isLate } from "./SeasonStrip";
import { downPayments, paymentReceipt } from "./useVoucherPrint";
import { useAgriCan } from "./usePermission";
import { Chip, Field, inputClass, primaryClass, Segmented } from "./shared";
import { collectInstallment, emptyPayment, fmt, METHODS, num, paymentError, today, type Method } from "@/services/agriPayments";

const STATUS: Record<string, string> = { paid: "مدفوع", partial: "جزئي", pending: "مستحق", cancelled: "ملغي" };

function CollectForm({ contract, row, number, onDone }: { contract: any; row: any; number: number; onDone: (c: any, collected: boolean) => void }) {
    const [amount, setAmount] = useState(String(row.remaining));
    const [payment, setPayment] = useState(emptyPayment);
    const [promised, setPromised] = useState("");
    const [notes, setNotes] = useState("");
    const deferred = payment.method === "deferred";
    const value = deferred ? 0 : num(amount);
    const half = Math.round(num(row.remaining) * 50) / 100;

    const pay = useMutation({
        mutationFn: () => {
            const { method, ...details } = payment;
            return collectInstallment(contract.id, {
                ...details, cheque_date: details.cheque_date || null, payment_method: method,
                installment_id: row.id, amount: value, promised_at: promised || null, notes: notes || null,
            });
        },
        onSuccess: (c: any) => {
            onDone(c, !deferred);
        },
        onError: (e) => toast.error(apiErrorMessage(e, "تعذر تسجيل العملية")),
    });

    const error = deferred
        ? (promised ? null : "حدد موعد السداد")
        : value <= 0 || value > row.remaining + 0.005
            ? `المبلغ من 0.01 إلى ${fmt(row.remaining)}`
            : paymentError(payment, value);

    const preview: ReceiptData = {
        title: deferred ? "تأجيل قسط" : "إيصال تحصيل", customer: contract.customer?.name, contract: contract.contract_number,
        amount: value, date: today(), stamp: deferred ? "آجل" : undefined,
        lines: [
            ["القسط", `رقم ${number}`],
            ["طريقة الدفع", METHODS[payment.method as Method]],
            ...(deferred ? [["موعد السداد", promised] as [string, string]] : [["رقم الإيصال", payment.receipt_number] as [string, string]]),
            ...(payment.method === "cheque" ? [["شيك رقم", payment.cheque_number] as [string, string], ["البنك", payment.bank_name] as [string, string]] : []),
            ["الباقي على القسط", fmt(Math.max(num(row.remaining) - value, 0))],
        ],
    };

    return (
        <form className="grid gap-4 border-t bg-muted/30 p-4 md:grid-cols-[1fr_16rem]" onSubmit={(e) => { e.preventDefault(); if (!error && !pay.isPending) pay.mutate(); }}>
            <div className="min-w-0 space-y-4">
                {!deferred && (
                    <Field label="المبلغ المحصل">
                        <Input type="number" min={0} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className="h-14 rounded-xl !text-3xl font-black tabular-nums" />
                        <div className="flex gap-2">
                            <Chip active={value === num(row.remaining)} onClick={() => setAmount(String(row.remaining))}>كل المتبقي</Chip>
                            <Chip active={value === half} onClick={() => setAmount(String(half))}>النصف</Chip>
                        </div>
                    </Field>
                )}
                <PaymentMethodFields value={payment} onChange={setPayment} />
                <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={deferred ? "موعد السداد *" : "موعد الباقي (لو دفع جزئي)"}>
                        <Input className={inputClass} type="date" min={today()} value={promised} onChange={(e) => setPromised(e.target.value)} />
                    </Field>
                    <Field label="ملاحظات"><Input className={inputClass} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
                </div>
            </div>
            <div className="space-y-3">
                <Receipt data={preview} />
                <p aria-live="polite" className="min-h-[1.25rem] text-center text-xs font-semibold text-[#96690c] dark:text-[#E0A526]">{error}</p>
                <Button type="submit" className={`h-12 w-full text-base ${primaryClass}`} disabled={!!error || pay.isPending}>
                    {pay.isPending ? "جاري الحفظ..." : deferred ? "تأجيل القسط" : "تسجيل التحصيل"}
                </Button>
            </div>
        </form>
    );
}

export default function PaymentsPanel({ contract, onChange, focus, onPrint, onVoucher }: {
    contract: any; onChange: (c: any) => void; focus?: number | null; onPrint: (data: ReceiptData) => void;
    /** سند جديد لسه متسجل دلوقتي */
    onVoucher: (data: ReceiptData) => void;
}) {
    const can = useAgriCan();
    // عقد بيتقفل بالاسترجاع: التحصيل موقوف عليه
    const collectable = contract.status === "active" && !contract.refund_plan?.closes_contract && can("collect");
    const typeOf = (r: any) => r.type ?? "crops";
    const focused = contract.installments.find((r: any) => r.id === focus);
    const [tab, setTab] = useState<"crops" | "services">(focused ? typeOf(focused) : "crops");
    const [open, setOpen] = useState<number | null>(focused && collectable ? focused.id : null);
    const rows: any[] = contract.installments.filter((i: any) => typeOf(i) === tab);
    // العقد بيتلغى أو اتلغى: الأقساط اللي مادفعهاش مالهاش لازمة قدام المستخدم
    const stopped = contract.status !== "active" || Boolean(contract.refund_plan?.open && contract.refund_plan.closes_contract);
    const [showStopped, setShowStopped] = useState(false);
    const unpaid = stopped ? rows.filter((r) => !(r.payments ?? []).length) : [];
    const [rescheduling, setRescheduling] = useState(false);
    const openRows = rows.filter((r) => r.status !== "cancelled" && num(r.remaining) > 0.005);
    const canReschedule = contract.status === "active" && !contract.refund_plan?.closes_contract && can("create") && openRows.length > 0;
    const hasServicesPlan = contract.installments.some((i: any) => i.type === "services") || num(contract.services_down_amount) > 0;

    const downs = downPayments(contract);
    const finish = (fresh: any, row: any, number: number, collected: boolean) => {
        setOpen(null);
        if (!collected) {
            toast.success("تم تأجيل القسط");
        } else {
            // الدفعة الجديدة هي الوحيدة اللي ماكانتش موجودة قبل التحصيل
            const known = new Set((row.payments ?? []).map((p: any) => p.id));
            const freshRow = fresh.installments.find((r: any) => r.id === row.id);
            const payment = freshRow?.payments?.find((p: any) => !known.has(p.id));
            toast.success("تم تسجيل التحصيل");
            if (payment) onVoucher(paymentReceipt(fresh, freshRow, payment, number));
        }
        onChange(fresh);
    };
    const rowRefs = useRef<Record<number, HTMLLIElement | null>>({});
    useEffect(() => { if (open) rowRefs.current[open]?.scrollIntoView({ block: "nearest" }); }, [open]);

    return (
        <section className="space-y-4">
            {hasServicesPlan && (
                <Segmented<"crops" | "services"> label="خطة الأقساط" value={tab} onChange={(t) => { setTab(t); setOpen(null); setRescheduling(false); }}
                    options={[{ value: "crops", label: "أقساط المحاصيل" }, { value: "services", label: "أقساط الخدمات" }]} />
            )}
            {rows.length > 0 && !stopped && (
                <div className="space-y-1">
                    <SeasonStrip tall rows={rows} active={open} onPick={(r: any) => setOpen(collectable && r.status !== "cancelled" && num(r.remaining) > 0.005 ? r.id : null)} />
                    <p className="flex justify-between text-xs tabular-nums text-muted-foreground"><span>{rows[0]?.due_date}</span><span>اضغط على أي قسط علشان تحصله</span><span>{rows[rows.length - 1]?.due_date}</span></p>
                </div>
            )}
            {rows.length === 0 && <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">لا توجد أقساط في الخطة دي.</p>}

            {canReschedule && (rescheduling
                ? <RescheduleForm key={tab} contract={contract} type={tab} rows={openRows}
                    onCancel={() => setRescheduling(false)}
                    onDone={(fresh) => { setRescheduling(false); onChange(fresh); }} />
                : <Button variant="outline" className="h-10 gap-1.5 rounded-xl" onClick={() => { setOpen(null); setRescheduling(true); }}><CalendarClock className="h-4 w-4" />إعادة جدولة المتبقي</Button>
            )}

            {downs.filter((d) => d.key === tab).map((d) => (
                <div key={d.key} className="flex items-center gap-3 rounded-xl border border-[#2F7D4F]/30 bg-[#F0F7F2] p-3 dark:bg-emerald-950/30">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-[#2F7D4F] text-white"><Check className="h-4 w-4" /></span>
                    <div className="min-w-0 flex-1">
                        <p className="font-bold tabular-nums">{fmt(d.amount)}</p>
                        <p className="text-xs text-muted-foreground">{d.label}، {METHODS[d.info?.method as Method] ?? "كاش"}، إيصال {d.info?.receipt_number ?? "—"}</p>
                    </div>
                    <Button variant="ghost" className="h-10 gap-1.5 px-3 text-xs" onClick={() => onPrint(d.receipt)}><Printer className="h-4 w-4" />طباعة</Button>
                </div>
            ))}

            {unpaid.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed px-4 py-2 text-sm">
                    <p>{unpaid.length === 1 ? "قسط واحد وقف" : `${unpaid.length} قسط وقفوا`} مع إلغاء العقد، بقيمة <b className="tabular-nums">{fmt(unpaid.reduce((sum, r) => sum + num(r.amount), 0))}</b>. مش مطلوبين من العميل.</p>
                    <Button variant="ghost" className="h-10" aria-expanded={showStopped} onClick={() => setShowStopped(!showStopped)}>{showStopped ? "إخفاء" : "عرضهم"}</Button>
                </div>
            )}
            <ol className="space-y-2">
                {rows.map((r, index) => {
                    if (unpaid.includes(r) && !showStopped) return null;
                    const late = !stopped && r.status !== "cancelled" && isLate(r);
                    const done = r.status === "paid";
                    const active = open === r.id;
                    return (
                        <li key={r.id} ref={(el) => { rowRefs.current[r.id] = el; }} className={`overflow-hidden rounded-xl border ${active ? "border-[#2F7D4F] shadow-lg" : late ? "border-[#B4432E]/60" : ""}`}>
                            <div className="flex flex-wrap items-center gap-3 p-3">
                                <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg text-sm font-black ${done ? "bg-[#2F7D4F] text-white" : late ? "bg-[#B4432E] text-white" : "bg-muted"}`}>{done ? <Check className="h-4 w-4" /> : index + 1}</span>
                                <div className="min-w-0 flex-1">
                                    <p className="font-bold tabular-nums">{fmt(r.amount)}{!done && num(r.paid_amount) > 0 && <span className="ms-2 text-xs font-normal text-muted-foreground">اتدفع منه {fmt(r.paid_amount)}</span>}</p>
                                    <p className={`text-xs ${late ? "font-bold text-[#B4432E]" : "text-muted-foreground"}`}>{late ? "متأخر، كان يستحق" : "يستحق"} {r.due_date}{r.promised_at ? `، موعد السداد ${r.promised_at.slice(0, 10)}` : ""}</p>
                                    {r.note && <p className="text-xs text-muted-foreground">{r.note}</p>}
                                </div>
                                {collectable && r.status !== "cancelled" && r.remaining > 0.005
                                    ? <Button size="sm" variant={active ? "outline" : "default"} className={active ? "rounded-lg" : primaryClass} aria-expanded={active} onClick={() => setOpen(active ? null : r.id)}>{active ? "إغلاق" : "تحصيل"}</Button>
                                    : <span className="text-xs font-bold text-muted-foreground">{STATUS[r.status] ?? r.status}</span>}
                            </div>
                            {(r.payments ?? []).map((p: any) => (
                                <div key={p.id} className="flex items-center gap-2 border-t bg-muted/30 py-1.5 pe-2 ps-3 text-xs">
                                    <span className="min-w-0 flex-1 text-muted-foreground">
                                        <b className="text-foreground">{fmt(p.amount)}</b> {METHODS[p.payment_method as Method] ?? "—"}، {p.paid_at}، إيصال {p.receipt_number ?? "—"}
                                        {p.reference ? `، مرجع ${p.reference}` : ""}{p.cheque_number ? `، شيك ${p.cheque_number} (${p.bank_name})` : ""}
                                    </span>
                                    <Button variant="ghost" className="h-10 gap-1.5 px-3 text-xs" onClick={() => onPrint(paymentReceipt(contract, r, p, index + 1))}><Printer className="h-4 w-4" />طباعة</Button>
                                </div>
                            ))}
                            {active && <CollectForm key={`${r.id}-${r.remaining}`} contract={contract} row={r} number={index + 1} onDone={(c, collected) => finish(c, r, index + 1, collected)} />}
                        </li>
                    );
                })}
            </ol>
        </section>
    );
}