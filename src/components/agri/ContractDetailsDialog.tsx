import React, { lazy, Suspense, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertTriangle, Ban, CheckCircle2, MapPin, Printer, Settings2, X } from "lucide-react";
import {
    AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { agriService, apiErrorMessage } from "@/services/AgriService";
import PaymentsPanel from "./PaymentsPanel";
import type { ReceiptData } from "./Receipt";
import RefundPanel from "./RefundPanel";
import { activePlots } from "./landReturn";
import LandMap from "./LandMap";
import { Field, Meter, primaryClass, Segmented } from "./shared";
import { VOUCHER_PAPER, type VoucherPaper } from "./printSettings";
import { useVoucherPrint } from "./useVoucherPrint";
import { useAgriCan } from "./usePermission";
import { fmt, METHODS, num, type Method } from "@/services/agriPayments";

const ContractPrintDialog = lazy(() => import("./ContractPrintDialog"));

export type ContractTab = "payments" | "refund" | "details";

/** عقد ملغي، أو بيترد للعميل، أو شغال */
export function contractState(c: any): { label: string; className: string } {
    if (c.status !== "active") return { label: "ملغي", className: "bg-slate-500 text-white" };
    if (c.refund_plan?.open) return { label: "قيد الاسترجاع", className: "bg-[#E0A526] text-[#2b1d00]" };
    return { label: "نشط", className: "bg-white/20 text-white" };
}

const upfront = (amount: number, info: any) =>
    !info ? fmt(amount) : info.method === "deferred" ? "آجل"
        : `${fmt(amount)} (${METHODS[info.method as Method]}، إيصال ${info.receipt_number})`;

export default function ContractDetailsDialog({ contractId, onClose, focus, initialTab = "payments" }: {
    contractId: number; focus?: number | null; initialTab?: ContractTab; onClose: () => void;
}) {
    const queryClient = useQueryClient();
    const can = useAgriCan();
    const key = ["agri-contract", contractId];
    const query = useQuery({ queryKey: key, queryFn: () => agriService.getContract(contractId) });
    const c: any = query.data;
    const [printing, setPrinting] = useState<{ preset?: string; scope?: string } | null>(null);
    const [confirmCancel, setConfirmCancel] = useState(false);
    const [tab, setTab] = useState<ContractTab>(initialTab);
    const [returning, setReturning] = useState(false);
    const voucher = useVoucherPrint();
    const [latest, setLatest] = useState<ReceiptData | null>(null);
    const issued = (data: ReceiptData) => {
        setLatest(data);
        if (voucher.settings.autoPrint) voucher.print(data);
    };

    const changed = (next: any) => {
        queryClient.setQueryData(key, next);
        ["agri-contracts", "agri-locations", "agri-summary", "agri-report", "agri-customers", "treasury-movements", "journal-entries", "treasuries"].forEach((k) => queryClient.invalidateQueries({ queryKey: [k] }));
    };
    const cancel = useMutation({
        mutationFn: () => agriService.cancelContract(contractId),
        onSuccess: (next) => { toast.success("تم إلغاء العقد"); changed(next); onClose(); },
        onError: (e) => toast.error(apiErrorMessage(e, "تعذر الإلغاء")),
    });

    if (!c) {
        return (
            <Dialog open onOpenChange={(o) => !o && onClose()}>
                <DialogContent dir="rtl" className="max-w-5xl">
                    <DialogHeader className="pe-8 ps-8 text-start sm:text-start"><DialogTitle>{query.isError ? "تعذر تحميل العقد" : "جاري تحميل العقد..."}</DialogTitle></DialogHeader>
                    {query.isError
                        ? <Button className="justify-self-start" variant="outline" onClick={() => query.refetch()}>إعادة المحاولة</Button>
                        : <div className="space-y-3">{[24, 12, 12, 12].map((h, i) => <div key={i} className="animate-pulse rounded-xl bg-muted motion-reduce:animate-none" style={{ height: h * 4 }} />)}</div>}
                </DialogContent>
            </Dialog>
        );
    }

    const refundable = Math.round((num(c.paid_amount) - num(c.refunded_amount)) * 100) / 100;
    const grand = num(c.grand_total);
    const percent = grand ? (num(c.net_paid_amount) / grand) * 100 : 0;
    const state = contractState(c);
    const summary: [string, React.ReactNode][] = [
        ["العميل", c.customer?.name], ["المندوب", c.sales_representative?.name ?? "—"], ["الخزنة", c.treasury_name ?? "—"],
        ["الميزانية", fmt(c.budget)], ["المحاصيل", fmt(c.crops_total)], ["الخدمات", fmt(c.services_total)],
        ["مقدم المحاصيل", upfront(num(c.initial_payment_amount) - num(c.services_down_amount), c.down_payment_info)],
        ["مقدم الخدمات", upfront(num(c.services_down_amount), c.services_payment_info)],
        ["المدفوع", fmt(c.net_paid_amount)], ["المتبقي", fmt(c.remaining_amount)],
        ["المسترد", fmt(c.refunded_amount)], ["البداية", c.start_date],
        ...(c.returned_total > 0 ? [["العقد قبل ارتجاع الأرض", fmt(grand + num(c.returned_total))], ["خصم أرض راجعة", fmt(c.returned_total)]] as [string, React.ReactNode][] : []),
    ];

    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent dir="rtl" className="flex max-h-[94vh] max-w-5xl flex-col gap-0 overflow-hidden p-0 [&>button]:text-white">
                <div className="space-y-4 bg-[#0F3D3E] p-5 text-white">
                    <DialogHeader className="space-y-1 pe-8 ps-8 text-start sm:text-start">
                        <DialogTitle className="text-balance text-xl">{c.customer?.name}</DialogTitle>
                        <p className="flex flex-wrap items-center gap-2 text-sm text-emerald-100">
                            <bdi dir="ltr">{c.contract_number}</bdi>
                            <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${state.className}`}>{state.label}</span>
                        </p>
                    </DialogHeader>
                    <dl className="grid grid-cols-3 gap-2 text-center">
                        {([["إجمالي العقد", grand], ["المدفوع", c.net_paid_amount], ["المتبقي", c.remaining_amount]] as const).map(([k, v]) => (
                            <div key={k} className="rounded-xl bg-white/10 px-2 py-3">
                                <dt className="text-xs text-emerald-100">{k}</dt>
                                <dd className="text-lg font-extrabold tabular-nums sm:text-2xl">{fmt(v)}</dd>
                            </div>
                        ))}
                    </dl>
                    <div className="space-y-1">
                        <Meter value={percent} label="نسبة التحصيل" className="h-1.5 !bg-white/20 [&>div]:!bg-[#E0A526]" />
                        <p className="text-xs text-emerald-100">اتحصل {Math.round(percent)}% من العقد</p>
                    </div>
                </div>

                <Tabs value={tab} onValueChange={(v) => setTab(v as ContractTab)} dir="rtl" className="min-h-0 flex-1 overflow-y-auto p-4">
                    <TabsList className="grid h-11 w-full grid-cols-3">
                        <TabsTrigger value="payments" className="h-9">التحصيل</TabsTrigger>
                        <TabsTrigger value="refund" className="h-9">الإلغاء والاسترجاع{c.refund_plan?.open && <span className="ms-2 h-2 w-2 rounded-full bg-[#E0A526]" />}</TabsTrigger>
                        <TabsTrigger value="details" className="h-9">التفاصيل</TabsTrigger>
                    </TabsList>
                    <TabsContent value="payments" className="space-y-4 pt-2">
                        {c.refund_plan?.closes_contract && c.status === "active" && (
                            <p className="flex items-center gap-2 rounded-xl bg-amber-50 p-3 text-sm font-semibold text-amber-900 dark:bg-amber-950/40 dark:text-amber-200"><AlertTriangle className="h-4 w-4 shrink-0" />العقد في مرحلة الاسترجاع، والتحصيل موقوف عليه.</p>
                        )}
                        <PaymentsPanel contract={c} onChange={changed} focus={focus} onPrint={voucher.print} onVoucher={issued} />
                    </TabsContent>
                    <TabsContent value="refund" className="pt-2">
                        <RefundPanel creating={returning} setCreating={setReturning} contract={c} refundable={refundable} onChange={changed} onPrint={voucher.print} onVoucher={issued} onPrintAgreement={() => setPrinting({ preset: "refund" })} />
                    </TabsContent>
                    <TabsContent value="details" className="space-y-4 pt-2">
                        <dl className="grid gap-x-6 sm:grid-cols-2">
                            {summary.map(([k, v]) => <div key={k} className="flex justify-between gap-3 border-b py-2 text-sm"><dt className="text-muted-foreground">{k}</dt><dd className="text-end font-semibold tabular-nums">{v}</dd></div>)}
                        </dl>
                        <LandMap className="h-40" parcels={activePlots(c).map((p: any) => ({ key: p.id, label: `قطعة ${p.plot_number}`, area: num(p.feddan) }))} />
                        {c.plots.map((p: any) => (
                            <div key={p.id} className="overflow-hidden rounded-2xl border">
                                <p className="flex items-center gap-2 bg-muted/50 px-3 py-2 text-sm font-bold"><MapPin className="h-4 w-4 text-emerald-600" />{p.location_name}، قطعة {p.plot_number}{p.returned && <span className="rounded-full bg-[#FBF1EE] px-2 py-0.5 text-xs text-[#9A3B26] dark:bg-[#9A3B26]/30 dark:text-[#E9A08D]">رجعت المخزن</span>}<span className="ms-auto">{fmt(p.feddan)} فدان</span></p>
                                {p.crops.map((x: any) => <div key={x.id} className="flex items-center gap-3 border-t py-1 pe-1 ps-3 text-sm"><span className="min-w-0 flex-1">{x.product_name} <span className="text-muted-foreground">({fmt(x.feddan)} فدان)</span></span><b className="tabular-nums">{fmt(x.total_price)}</b><Button variant="ghost" className="h-10 gap-1.5 px-3 text-xs" aria-label={`طباعة ${x.product_name}`} onClick={() => setPrinting({ scope: `crop-${x.id}` })}><Printer className="h-4 w-4" />طباعة</Button></div>)}
                            </div>
                        ))}
                        {c.services.length > 0 && (
                            <div className="overflow-hidden rounded-2xl border">
                                <p className="bg-muted/50 px-3 py-2 text-sm font-bold">الخدمات</p>
                                {c.services.map((s: any) => <div key={s.id} className="flex items-center gap-3 border-t py-1 pe-1 ps-3 text-sm"><span className="min-w-0 flex-1">{s.service_name}</span><b className="tabular-nums">{fmt(s.price)}</b><Button variant="ghost" className="h-10 gap-1.5 px-3 text-xs" aria-label={`طباعة ${s.service_name}`} onClick={() => setPrinting({ scope: `service-${s.id}` })}><Printer className="h-4 w-4" />طباعة</Button></div>)}
                            </div>
                        )}
                    </TabsContent>
                </Tabs>

                {latest && (
                    <div role="status" className="flex items-center gap-3 border-t border-[#2F7D4F]/30 bg-[#EAF3ED] px-4 py-2 text-sm text-[#174C3C] dark:bg-emerald-950/60 dark:text-emerald-100">
                        <CheckCircle2 className="h-5 w-5 shrink-0" />
                        <p className="min-w-0 flex-1 truncate"><b>{latest.title}</b> بمبلغ <b className="tabular-nums">{fmt(latest.amount)}</b></p>
                        <Button className={`h-10 ${primaryClass}`} onClick={() => voucher.print(latest)}><Printer className="me-2 h-4 w-4" />{latest.direction === "out" ? "طباعة السند" : "طباعة الإيصال"}</Button>
                        <Button size="icon" variant="ghost" aria-label="إخفاء" onClick={() => setLatest(null)}><X className="h-4 w-4" /></Button>
                    </div>
                )}

                <footer className="flex flex-wrap items-center gap-2 border-t p-3">
                    <Button className={`h-10 ${primaryClass}`} onClick={() => setPrinting({})}><Printer className="me-2 h-4 w-4" />طباعة العقد</Button>
                    <Popover>
                        <PopoverTrigger asChild><Button variant="outline" className="h-10 rounded-xl"><Settings2 className="me-2 h-4 w-4" />إعداد الإيصالات</Button></PopoverTrigger>
                        <PopoverContent dir="rtl" align="start" className="w-80 space-y-4">
                            <Field label="ورق الإيصالات والسندات">
                                <Segmented<VoucherPaper> label="ورق الإيصالات" value={voucher.settings.voucherPaper} onChange={(voucherPaper) => voucher.update({ voucherPaper })}
                                    options={(Object.keys(VOUCHER_PAPER) as VoucherPaper[]).map((p) => ({ value: p, label: VOUCHER_PAPER[p] }))} />
                            </Field>
                            <label className="flex min-h-10 cursor-pointer items-center gap-3 text-sm font-semibold">
                                <Checkbox checked={voucher.settings.autoPrint} onCheckedChange={(v) => voucher.update({ autoPrint: v === true })} />اطبع تلقائي بعد كل تحصيل أو صرف
                            </label>
                        </PopoverContent>
                    </Popover>
                    <span className="flex-1" />
                    {c.status === "active" && !c.refund_plan?.open && can(refundable > 0 ? "refund" : "delete") && (
                        // العميل دافع: الإلغاء بيبدأ بتحديد اللي هيرجعله وعلى كام دفعة
                        <Button variant="ghost" className="h-10 text-destructive" onClick={() => { if (refundable > 0) { setTab("refund"); setReturning(true); } else setConfirmCancel(true); }}><Ban className="me-2 h-4 w-4" />إلغاء العقد</Button>
                    )}
                </footer>

                {voucher.node}
                {printing && <Suspense fallback={null}><ContractPrintDialog contract={c} preset={printing.preset} initialScope={printing.scope} onClose={() => setPrinting(null)} /></Suspense>}
                <AlertDialog open={confirmCancel} onOpenChange={setConfirmCancel}>
                    <AlertDialogContent dir="rtl">
                        <AlertDialogHeader className="text-start sm:text-start">
                            <AlertDialogTitle>إلغاء العقد؟</AlertDialogTitle>
                            <AlertDialogDescription>الأرض هترجع متاحة للحجز، وقيد العقد هيتعكس في الحسابات.</AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter className="gap-2">
                            <AlertDialogCancel>رجوع</AlertDialogCancel>
                            <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" disabled={cancel.isPending} onClick={(e) => { e.preventDefault(); cancel.mutate(); }}>إلغاء العقد</AlertDialogAction>
                        </AlertDialogFooter>
                    </AlertDialogContent>
                </AlertDialog>
            </DialogContent>
        </Dialog>
    );
}