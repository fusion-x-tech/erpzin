import React, { useEffect, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertCircle, Check, HandCoins, Printer, Undo2, Warehouse } from "lucide-react";
import {
    AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { agriService, apiErrorMessage } from "@/services/AgriService";
import { cents, emptyPayment, fmt, METHODS, num, paymentError, today, type Method } from "@/services/agriPayments";
import { activePlots } from "./landReturn";
import LandReturnForm, { outClass } from "./LandReturnForm";
import PaymentMethodFields from "./PaymentMethodFields";
import Receipt from "./Receipt";
import { Empty, Field, inputClass, Meter } from "./shared";
import { refundReceipt } from "./useVoucherPrint";
import type { ReceiptData } from "./Receipt";
import { useAgriCan } from "./usePermission";

interface Props {
    contract: any; refundable: number; onChange: (c: any) => void;
    onPrint: (data: ReceiptData) => void; onVoucher: (data: ReceiptData) => void; onPrintAgreement: () => void;
}

function PayForm({ contract, row, last, onDone }: { contract: any; row: any; last: boolean; onDone: (c: any) => void }) {
    const [amount, setAmount] = useState(String(row.remaining));
    const [payment, setPayment] = useState(emptyPayment);
    const [notes, setNotes] = useState("");
    const value = num(amount);
    const error = value <= 0 || cents(value) > cents(row.remaining) ? `المبلغ من 0.01 إلى ${fmt(row.remaining)}`
        // رقم السند اختياري هنا: السيرفر بيولده لو فاضي
        : paymentError({ ...payment, receipt_number: payment.receipt_number || "auto" }, value);
    const closing = last && contract.refund_plan.closes_contract && cents(value) === cents(row.remaining);

    const pay = useMutation({
        mutationFn: () => {
            const { method, ...details } = payment;
            return agriService.payRefundInstallment(contract.id, {
                ...details, cheque_date: details.cheque_date || null, payment_method: method,
                refund_installment_id: row.id, amount: value, notes: notes.trim() || null,
            });
        },
        onSuccess: onDone,
        onError: (e) => toast.error(apiErrorMessage(e, "تعذر صرف القسط")),
    });

    return (
        <form className="grid gap-4 border-t bg-muted/30 p-4 md:grid-cols-[1fr_16rem]" onSubmit={(e) => { e.preventDefault(); if (!error && !pay.isPending) pay.mutate(); }}>
            <div className="min-w-0 space-y-4">
                <Field label="المبلغ المصروف للعميل">
                    <Input type="number" min={0} step="0.01" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className="h-14 rounded-xl !text-3xl font-black tabular-nums" />
                </Field>
                <PaymentMethodFields value={payment} onChange={setPayment} exclude={["deferred"]} receiptLabel="رقم سند الصرف" receiptOptional />
                <Field label="ملاحظات"><Input className={inputClass} value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
            </div>
            <div className="space-y-3">
                <Receipt data={{
                    direction: "out", title: "سند صرف استرجاع", customer: contract.customer?.name, contract: contract.contract_number, amount: value, date: today(), number: payment.receipt_number || "تلقائي",
                    lines: [["عن", `قسط استرجاع رقم ${row.sequence}`], ["الخزنة", contract.treasury_name], ["طريقة الصرف", METHODS[payment.method as Method]]],
                }} />
                {closing && <p className="flex gap-2 rounded-xl bg-amber-50 p-3 text-xs font-semibold leading-5 text-amber-900 dark:bg-amber-950/40 dark:text-amber-200"><AlertCircle className="h-4 w-4 shrink-0" />ده آخر قسط: بعد الصرف العقد هيتقفل{contract.refund_plan.land ? "" : " والأرض هترجع متاحة"}.</p>}
                <p aria-live="polite" className="min-h-5 text-center text-xs font-semibold text-destructive">{error}</p>
                <Button type="submit" className={`h-12 w-full text-base ${outClass}`} disabled={!!error || pay.isPending}>{pay.isPending ? "جاري الصرف..." : "صرف للعميل"}</Button>
            </div>
        </form>
    );
}

export default function RefundPanel({ contract: c, refundable, onChange, onPrint, onVoucher, onPrintAgreement }: Props) {
    const can = useAgriCan();
    const plan = c.refund_plan;
    const open = Boolean(plan?.open) && c.status === "active";
    const rows: any[] = plan?.installments ?? [];
    const next = rows.find((r) => r.status === "pending" || r.status === "partial");
    const [active, setActive] = useState<number | null>(null);
    const [creating, setCreating] = useState(false);
    const [stopping, setStopping] = useState(false);
    useEffect(() => { setActive(null); }, [c.id]);

    const stop = useMutation({
        mutationFn: () => agriService.cancelRefundPlan(c.id),
        onSuccess: (n) => { toast.success("اتوقف الاسترجاع والعقد رجع زي ما كان"); setStopping(false); onChange(n); },
        onError: (e) => toast.error(apiErrorMessage(e, "تعذر إيقاف الخطة")),
    });

    const paid = (fresh: any) => {
        setActive(null);
        const voucher = fresh.refunds[fresh.refunds.length - 1];
        toast.success(fresh.status === "cancelled" ? "اتصرف آخر قسط واتقفل العقد" : "اتصرف القسط للعميل");
        onVoucher(refundReceipt(fresh, voucher));
        onChange(fresh);
    };

    const history = c.refunds.length > 0 && (
        <section className="overflow-hidden rounded-2xl border">
            <h3 className="flex justify-between bg-muted/50 px-4 py-3 text-sm font-bold"><span>سندات الصرف</span><span className="tabular-nums">{fmt(c.refunded_amount)}</span></h3>
            {[...c.refunds].reverse().map((r: any) => (
                <div key={r.id} className="flex items-center gap-3 border-t py-2 pe-2 ps-4 text-sm">
                    <div className="min-w-0 flex-1">
                        <p className="font-bold tabular-nums">{fmt(r.amount)}</p>
                        <p className="text-xs text-muted-foreground">{METHODS[r.payment_method as Method] ?? "—"}، {r.refunded_at}، سند <bdi dir="ltr">{r.receipt_number ?? "—"}</bdi></p>
                    </div>
                    <Button variant="ghost" className="h-10 gap-2" onClick={() => onPrint(refundReceipt(c, r))}><Printer className="h-4 w-4" />طباعة</Button>
                </div>
            ))}
        </section>
    );

    const land = c.land_returns?.length > 0 && (
        <section className="overflow-hidden rounded-2xl border">
            <h3 className="flex items-center gap-2 bg-muted/50 px-4 py-3 text-sm font-bold"><Warehouse className="h-4 w-4" />أرض رجعت المخزن</h3>
            {c.land_returns.map((r: any) => (
                <div key={r.id} className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t px-4 py-2.5 text-sm">
                    <div className="min-w-40 flex-1">
                        <p className="font-bold">قطعة <bdi dir="ltr">{r.plot_number}</bdi>، {fmt(r.feddan)} فدان</p>
                        <p className="text-xs text-muted-foreground">{r.location_name}، {r.return_date}، {r.status === "sold" ? "اتحجزت في عقد تاني" : "متاحة للحجز"}</p>
                    </div>
                    <p><span className="block text-xs text-muted-foreground">الراجع للعميل</span><b className="tabular-nums">{fmt(r.refund_amount)}</b></p>
                    <p><span className="block text-xs text-muted-foreground">خصم على العميل</span><b className="tabular-nums">{fmt(r.discount)}</b></p>
                </div>
            ))}
        </section>
    );

    if (!open) {
        const allowed = c.status === "active" && can("refund") && activePlots(c).length > 0;
        return (
            <div className="space-y-5">
                {allowed && creating ? <LandReturnForm contract={c} refundable={refundable} onCancel={() => setCreating(false)} onChange={(n) => { setCreating(false); onChange(n); }} />
                    : allowed ? (
                        <Empty icon={Undo2} title={`العميل دافع ${fmt(refundable)}`} text="رجّع الأرض كلها أو قطع منها، وحدد الفلوس اللي ياخدها وعلى كام دفعة."
                            action={<Button className={outClass} onClick={() => setCreating(true)}><Undo2 className="me-2 h-4 w-4" />ارتجاع أرض</Button>} />
                    ) : !history && !land && <Empty icon={Undo2} title="مفيش استرجاع على العقد" text={c.status !== "active" ? "العقد ملغي." : "محتاج صلاحية الاسترجاع علشان ترجّع أرض."} />}
                {land}
                {history}
            </div>
        );
    }

    return (
        <div className="space-y-5">
            <section className="space-y-3 rounded-2xl bg-[#9A3B26] p-5 text-white">
                <div className="flex flex-wrap items-end justify-between gap-3">
                    <div>
                        <p className="text-sm text-white/80">باقي للعميل</p>
                        <p className="text-4xl font-black tabular-nums">{fmt(plan.remaining)}</p>
                    </div>
                    {next && <p className="text-sm">القسط الجاي <b className="tabular-nums">{fmt(next.remaining)}</b> يوم <b className="tabular-nums">{next.due_date}</b></p>}
                </div>
                <Meter value={(plan.paid / plan.total) * 100} label="نسبة الاسترجاع" className="h-2 !bg-white/20 [&>div]:!bg-white" />
                <p className="text-xs text-white/85">اتصرف {fmt(plan.paid)} من {fmt(plan.total)}. {plan.closes_contract ? "التحصيل واقف، والعقد هيتقفل بعد آخر قسط." : plan.land ? "العقد مستمر بباقي الأرض." : "العقد مستمر."}{plan.reason ? ` السبب: ${plan.reason}` : ""}</p>
            </section>

            <ol className="space-y-2">
                {rows.map((r) => {
                    const done = r.status === "paid";
                    const late = !done && r.due_date < today();
                    const isOpen = active === r.id;
                    return (
                        <li key={r.id} className={`overflow-hidden rounded-xl border ${isOpen ? "border-[#9A3B26] shadow-lg" : late ? "border-amber-500/60" : ""}`}>
                            <div className="flex flex-wrap items-center gap-3 p-3">
                                <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg text-sm font-black ${done ? "bg-[#2F7D4F] text-white" : late ? "bg-amber-500 text-white" : "bg-muted"}`}>{done ? <Check className="h-4 w-4" /> : r.sequence}</span>
                                <div className="min-w-0 flex-1">
                                    <p className="font-bold tabular-nums">{fmt(r.amount)}{r.status === "partial" && <span className="ms-2 text-xs font-normal text-muted-foreground">اتصرف منه {fmt(r.paid_amount)}</span>}</p>
                                    <p className={`text-xs ${late ? "font-bold text-amber-700 dark:text-amber-400" : "text-muted-foreground"}`}>{done ? "اتصرف" : late ? "فات معاده" : "معاده"} {r.due_date}</p>
                                </div>
                                {done ? <span className="text-xs font-bold text-[#2F7D4F]">تم</span> : can("refund") && (
                                    <Button className={`h-10 ${isOpen ? "rounded-xl" : outClass}`} variant={isOpen ? "outline" : "default"} aria-expanded={isOpen} onClick={() => setActive(isOpen ? null : r.id)}>
                                        {isOpen ? "إغلاق" : <><HandCoins className="me-2 h-4 w-4" />صرف</>}
                                    </Button>
                                )}
                            </div>
                            {isOpen && <PayForm key={`${r.id}-${r.remaining}`} contract={c} row={r} last={rows.filter((x) => x.status !== "paid").length === 1} onDone={paid} />}
                        </li>
                    );
                })}
            </ol>

            {land}
            {history}
            <div className="flex flex-wrap justify-between gap-2">
                <Button variant="outline" className="h-10 rounded-xl" onClick={onPrintAgreement}><Printer className="me-2 h-4 w-4" />طباعة اتفاق الاسترجاع</Button>
                {can("refund") && <Button variant="ghost" className="h-10 text-destructive" onClick={() => setStopping(true)}>إيقاف الخطة</Button>}
            </div>

            <AlertDialog open={stopping} onOpenChange={setStopping}>
                <AlertDialogContent dir="rtl">
                    <AlertDialogHeader className="text-start sm:text-start">
                        <AlertDialogTitle>إيقاف خطة الاسترجاع؟</AlertDialogTitle>
                        <AlertDialogDescription>{plan.land && "الأرض هترجع من المخزن للعميل، والخصم هيتعكس، وأقساطه ترجع لقيمتها. "}باقي {fmt(plan.remaining)} مش هيتصرف، والعقد يرجع للتحصيل. اللي اتصرف ({fmt(plan.paid)}) بيفضل مسجل ويتضاف على أقساط العميل.</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="gap-2">
                        <AlertDialogCancel>رجوع</AlertDialogCancel>
                        <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" disabled={stop.isPending} onClick={(e) => { e.preventDefault(); stop.mutate(); }}>إيقاف الخطة</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}