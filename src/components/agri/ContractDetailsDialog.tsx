import React, { useRef } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useReactToPrint } from "react-to-print";
import { toast } from "sonner";
import { Ban, MapPin, Printer, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { agriService, apiErrorMessage } from "@/services/AgriService";
import PaymentsPanel from "./PaymentsPanel";
import LandMap from "./LandMap";
import { tafqeet } from "./tafqeet";
import { Meter, primaryClass } from "./shared";
import { fmt, METHODS, num, type Method } from "@/services/agriPayments";

const upfront = (amount: number, info: any) =>
    !info ? fmt(amount) : info.method === "deferred" ? "آجل"
        : `${fmt(amount)} (${METHODS[info.method as Method]}، إيصال ${info.receipt_number})`;

export default function ContractDetailsDialog({ contract: c, onChange, onClose, focus }: {
    focus?: number | null; contract: any; onChange: (c: any) => void; onClose: () => void;
}) {
    const printRef = useRef<HTMLDivElement>(null);
    const print = useReactToPrint({ contentRef: printRef });
    const queryClient = useQueryClient();
    const refresh = () => ["agri-contracts", "agri-locations"].forEach((k) => queryClient.invalidateQueries({ queryKey: [k] }));
    const refundable = Number((num(c.paid_amount) - num(c.refunded_amount)).toFixed(2));

    const refund = useMutation({
        mutationFn: () => agriService.refundContract(c.id, refundable),
        onSuccess: (next) => { toast.success("تم تسجيل رد المبلغ"); refresh(); onChange(next); },
        onError: (e) => toast.error(apiErrorMessage(e, "تعذر رد المبلغ")),
    });
    const cancel = useMutation({
        mutationFn: () => agriService.cancelContract(c.id),
        onSuccess: () => { toast.success("تم إلغاء العقد"); refresh(); onClose(); },
        onError: (e) => toast.error(apiErrorMessage(e, "تعذر الإلغاء")),
    });

    const summary: [string, React.ReactNode][] = [
        ["العميل", c.customer?.name], ["المندوب", c.sales_representative?.name ?? "—"], ["الخزنة", c.treasury_name ?? "—"],
        ["الميزانية", fmt(c.budget)], ["المحاصيل", fmt(c.crops_total)], ["الخدمات", fmt(c.services_total)],
        ["مقدم المحاصيل", upfront(num(c.initial_payment_amount) - num(c.services_down_amount), c.down_payment_info)],
        ["مقدم الخدمات", upfront(num(c.services_down_amount), c.services_payment_info)],
        ["المدفوع", fmt(c.net_paid_amount)], ["المتبقي", fmt(c.remaining_amount)],
        ["المسترد", fmt(c.refunded_amount)], ["البداية", c.start_date],
    ];
    const cell = "border p-2 text-start";
    const grand = num(c.grand_total) || num(c.crops_total) + num(c.services_total);
    const percent = grand ? (num(c.net_paid_amount) / grand) * 100 : 0;

    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent dir="rtl" className="flex max-h-[94vh] max-w-5xl flex-col gap-0 overflow-hidden p-0">
                <div className="space-y-4 bg-[#0F3D3E] p-5 text-white">
                    <DialogHeader className="space-y-1 pe-8 ps-8 text-start sm:text-start">
                        <DialogTitle className="text-xl">{c.customer?.name}</DialogTitle>
                        <p className="flex flex-wrap items-center gap-2 text-sm text-emerald-100">
                            <bdi dir="ltr">{c.contract_number}</bdi>
                            <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${c.status === "active" ? "bg-white/20 text-white" : "bg-red-500 text-white"}`}>{c.status === "active" ? "نشط" : "ملغي"}</span>
                        </p>
                    </DialogHeader>
                    <dl className="grid grid-cols-3 gap-2 text-center">
                        {[["إجمالي العقد", grand], ["المدفوع", c.net_paid_amount], ["المتبقي", c.remaining_amount]].map(([k, v]) => (
                            <div key={String(k)} className="rounded-xl bg-white/10 px-2 py-3">
                                <dt className="text-xs text-emerald-100">{k}</dt>
                                <dd className="text-lg font-extrabold tabular-nums sm:text-2xl">{fmt(v as number)}</dd>
                            </div>
                        ))}
                    </dl>
                    <div className="space-y-1">
                        <Meter value={percent} label="نسبة التحصيل" className="h-1.5 !bg-white/20 [&>div]:!bg-[#E0A526]" />
                        <p className="text-xs text-emerald-100">اتحصل {Math.round(percent)}% من العقد</p>
                    </div>
                </div>

                <Tabs defaultValue="payments" dir="rtl" className="min-h-0 flex-1 overflow-y-auto p-4">
                    <TabsList className="grid w-full grid-cols-2">
                        <TabsTrigger value="payments">الأقساط والتحصيل</TabsTrigger>
                        <TabsTrigger value="details">تفاصيل العقد</TabsTrigger>
                    </TabsList>
                    <TabsContent value="payments" className="pt-2"><PaymentsPanel contract={c} onChange={onChange} focus={focus} /></TabsContent>
                    <TabsContent value="details" className="space-y-4 pt-2">
                        <dl className="grid gap-x-6 sm:grid-cols-2">
                            {summary.map(([k, v]) => <div key={k} className="flex justify-between gap-3 border-b py-2 text-sm"><dt className="text-muted-foreground">{k}</dt><dd className="text-end font-semibold">{v}</dd></div>)}
                        </dl>
                        <LandMap className="h-40" parcels={c.plots.map((p: any) => ({ key: p.id, label: `قطعة ${p.plot_number}`, area: num(p.feddan) }))} />
                        {c.plots.map((p: any) => (
                            <div key={p.id} className="overflow-hidden rounded-2xl border">
                                <p className="flex items-center gap-2 bg-muted/50 px-3 py-2 text-sm font-bold"><MapPin className="h-4 w-4 text-emerald-600" />{p.location_name}، قطعة {p.plot_number}<span className="ms-auto">{fmt(p.feddan)} فدان</span></p>
                                {p.crops.map((x: any) => <p key={x.id} className="flex justify-between border-t px-3 py-2 text-sm"><span>{x.product_name} <span className="text-muted-foreground">({fmt(x.feddan)} فدان)</span></span><b className="tabular-nums">{fmt(x.total_price)}</b></p>)}
                            </div>
                        ))}
                        {c.services.length > 0 && (
                            <div className="overflow-hidden rounded-2xl border">
                                <p className="bg-muted/50 px-3 py-2 text-sm font-bold">الخدمات</p>
                                {c.services.map((s: any) => <p key={s.id} className="flex justify-between border-t px-3 py-2 text-sm"><span>{s.service_name}</span><b className="tabular-nums">{fmt(s.price)}</b></p>)}
                            </div>
                        )}
                    </TabsContent>
                </Tabs>

                <footer className="flex flex-wrap items-center gap-2 border-t p-3">
                    <Button className={primaryClass} onClick={() => print()}><Printer className="me-2 h-4 w-4" />طباعة العقد</Button>
                    <span className="flex-1" />
                    {c.status === "active" && refundable > 0 && (
                        <Button variant="outline" disabled={refund.isPending} onClick={() => window.confirm(`رد ${fmt(refundable)} من خزنة العقد؟`) && refund.mutate()}><Undo2 className="me-2 h-4 w-4" />رد المبلغ المحصل</Button>
                    )}
                    {c.status === "active" && (
                        <Button variant="ghost" className="text-destructive" disabled={cancel.isPending} onClick={() => window.confirm("إلغاء العقد وتحرير الفدادين؟") && cancel.mutate()}><Ban className="me-2 h-4 w-4" />إلغاء العقد</Button>
                    )}
                </footer>

                <div className="hidden">
                    <div ref={printRef} dir="rtl" className="space-y-5 bg-white p-8 text-sm text-black">
                        <h1 className="border-b-4 border-green-700 pb-3 text-center text-2xl font-bold">عقد استثمار زراعي <span dir="ltr">{c.contract_number}</span></h1>
                        <div className="grid grid-cols-2 gap-2">{summary.map(([k, v]) => <div key={k}>{k}: <b>{v}</b></div>)}</div>
                        <table className="w-full border">
                            <thead><tr>{["المكان", "القطعة", "المحصول", "الفدادين", "السعر"].map((h) => <th key={h} className={cell}>{h}</th>)}</tr></thead>
                            <tbody>
                                {c.plots.flatMap((p: any) => p.crops.map((x: any) => (
                                    <tr key={x.id}>{[p.location_name, p.plot_number, x.product_name, fmt(x.feddan), fmt(x.total_price)].map((v, i) => <td key={i} className={cell}>{v}</td>)}</tr>
                                )))}
                            </tbody>
                        </table>
                        {c.services.length > 0 && (
                            <table className="w-full border">
                                <thead><tr><th className={cell}>الخدمة</th><th className={cell}>السعر</th></tr></thead>
                                <tbody>{c.services.map((s: any) => <tr key={s.id}><td className={cell}>{s.service_name}</td><td className={cell}>{fmt(s.price)}</td></tr>)}</tbody>
                            </table>
                        )}
                        {["crops", "services"].map((type) => {
                            const rows = c.installments.filter((i: any) => (i.type ?? "crops") === type);
                            if (!rows.length) return null;
                            return (
                                <table key={type} className="w-full border">
                                    <caption className="mb-1 font-bold">{type === "crops" ? "أقساط المحاصيل" : "أقساط الخدمات"}</caption>
                                    <thead><tr>{["#", "الاستحقاق", "القيمة", "المدفوع"].map((h) => <th key={h} className={cell}>{h}</th>)}</tr></thead>
                                    <tbody>{rows.map((r: any, i: number) => <tr key={r.id}>{[i + 1, r.due_date, fmt(r.amount), fmt(r.paid_amount)].map((v, x) => <td key={x} className={cell}>{v}</td>)}</tr>)}</tbody>
                                </table>
                            );
                        })}
                        <p>إجمالي العقد كتابةً: فقط {tafqeet(grand)} لا غير</p>
                        <div className="grid grid-cols-2 gap-8 pt-10"><div className="border-t pt-2">توقيع العميل</div><div className="border-t pt-2">توقيع الشركة</div></div>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}