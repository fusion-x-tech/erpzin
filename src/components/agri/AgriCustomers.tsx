import React, { lazy, Suspense, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { HandCoins, MoreVertical, Pencil, Phone, MessageCircle, Trash2, Undo2, UserPlus } from "lucide-react";
import MainLayout from "@/components/layout/MainLayout";
import {
    AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import api from "@/lib/api";
import { apiErrorMessage } from "@/services/AgriService";
import type { ContractTab } from "./ContractDetailsDialog";
import { reminderLink, type CustomerRow } from "./customerBoard";
import CustomersBoard from "./CustomersBoard";
import CustomerSheet from "./CustomerSheet";
import { useCompany } from "./printSettings";
import { Field, inputClass, primaryClass } from "./shared";

const ContractDetailsDialog = lazy(() => import("./ContractDetailsDialog"));

function CustomerForm({ customer, onClose }: { customer: CustomerRow | null; onClose: () => void }) {
    const queryClient = useQueryClient();
    const [f, setF] = useState({ name: customer?.name ?? "", phone: customer?.phone ?? "", email: customer?.email ?? "", address: customer?.address ?? "", notes: customer?.notes ?? "" });
    const set = (key: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [key]: e.target.value });
    const save = useMutation({
        mutationFn: async () => {
            const body = Object.fromEntries(Object.entries(f).map(([k, v]) => [k, v.trim() || null]));
            return customer ? api.patch(`/customer/${customer.id}`, body) : api.post("/customer", body);
        },
        onSuccess: () => {
            toast.success(customer ? "اتحفظت بيانات العميل" : "اتضاف العميل");
            ["agri-customers", "agri-contract", "agri-contracts", "customers"].forEach((k) => queryClient.invalidateQueries({ queryKey: [k] }));
            onClose();
        },
        onError: (e) => toast.error(apiErrorMessage(e, "تعذر حفظ العميل")),
    });
    return (
        <Dialog open onOpenChange={(o) => !o && !save.isPending && onClose()}>
            <DialogContent dir="rtl" className="sm:max-w-lg">
                <DialogHeader className="pe-8 ps-8 text-start sm:text-start"><DialogTitle>{customer ? "تعديل بيانات العميل" : "عميل جديد"}</DialogTitle></DialogHeader>
                <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (f.name.trim() && !save.isPending) save.mutate(); }}>
                    <Field label="الاسم *"><Input autoFocus className={inputClass} value={f.name} onChange={set("name")} /></Field>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <Field label="الهاتف" hint="بكود الدولة علشان التذكير يروح على واتساب العميل على طول"><Input dir="ltr" type="tel" className={`${inputClass} text-end`} value={f.phone} onChange={set("phone")} /></Field>
                        <Field label="البريد الإلكتروني"><Input dir="ltr" type="email" className={`${inputClass} text-end`} value={f.email} onChange={set("email")} /></Field>
                    </div>
                    <Field label="العنوان"><Input className={inputClass} value={f.address} onChange={set("address")} /></Field>
                    <Field label="ملاحظات"><Textarea rows={3} value={f.notes} onChange={set("notes")} /></Field>
                    <Button type="submit" className={`h-12 w-full text-base ${primaryClass}`} disabled={!f.name.trim() || save.isPending}>{save.isPending ? "جاري الحفظ..." : customer ? "حفظ التعديل" : "إضافة العميل"}</Button>
                </form>
            </DialogContent>
        </Dialog>
    );
}

export default function AgriCustomers() {
    const queryClient = useQueryClient();
    const company = useCompany();
    const [opened, setOpened] = useState<CustomerRow | null>(null);
    const [editing, setEditing] = useState<CustomerRow | "new" | null>(null);
    const [deleting, setDeleting] = useState<CustomerRow | null>(null);
    const [contract, setContract] = useState<{ id: number; tab: ContractTab } | null>(null);
    const showContract = (id: number, tab: ContractTab) => { setOpened(null); setContract({ id, tab }); };

    const remove = useMutation({
        mutationFn: (id: number) => api.delete("/customer/delete", { data: { items: [id] } }),
        onSuccess: () => { toast.success("اتحذف العميل"); setDeleting(null); queryClient.invalidateQueries({ queryKey: ["agri-customers"] }); },
        onError: (e) => { toast.error(apiErrorMessage(e, "تعذر حذف العميل")); setDeleting(null); },
    });

    /** العميل بعقد واحد عليه فلوس يفتح التحصيل على طول، وغير كده يختار العقد من ملفه */
    const collect = (r: CustomerRow) => {
        const open = r.contracts.filter((c) => c.state === "active" && c.remaining > 0.005);
        if (open.length === 1) showContract(open[0].id, "payments"); else setOpened(r);
    };

    return (
        <MainLayout activeItem="crm">
            <div dir="rtl" className="mx-auto w-full max-w-[1480px] space-y-4 pb-8">
                <header className="flex flex-wrap items-center justify-between gap-3">
                    <h1 className="text-2xl font-black">العملاء</h1>
                    <Button className={`h-11 ${primaryClass}`} onClick={() => setEditing("new")}><UserPlus className="me-2 h-4 w-4" />عميل جديد</Button>
                </header>
                <CustomersBoard onOpen={setOpened} renderActions={(r, month) => (
                    <>
                        {r.refund_due > 0.005
                            ? <Button className="h-10 rounded-xl bg-[#9A3B26] font-bold text-white hover:bg-[#7F2F1D]" onClick={() => { const c = r.contracts.find((x) => x.state === "refunding"); if (c) showContract(c.id, "refund"); }}><Undo2 className="me-2 h-4 w-4" />صرف</Button>
                            : r.remaining > 0.005 ? <Button className={`h-10 ${primaryClass}`} onClick={() => collect(r)}><HandCoins className="me-2 h-4 w-4" />تحصيل</Button>
                                : <Button variant="outline" className="h-10 rounded-xl" onClick={() => setOpened(r)}>الملف</Button>}
                        <DropdownMenu dir="rtl">
                            <DropdownMenuTrigger asChild><Button size="icon" variant="ghost" className="h-10 w-10" aria-label={`خيارات ${r.name}`}><MoreVertical className="h-4 w-4" /></Button></DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-48">
                                {r.phone && <DropdownMenuItem asChild className="min-h-10"><a href={`tel:${r.phone}`}><Phone className="me-2 h-4 w-4" />اتصال</a></DropdownMenuItem>}
                                {r.month_remaining + r.overdue_before > 0.005 && <DropdownMenuItem asChild className="min-h-10"><a href={reminderLink(r, month, company.name)} target="_blank" rel="noreferrer"><MessageCircle className="me-2 h-4 w-4" />رسالة تذكير</a></DropdownMenuItem>}
                                <DropdownMenuItem className="min-h-10" onSelect={() => setEditing(r)}><Pencil className="me-2 h-4 w-4" />تعديل البيانات</DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem className="min-h-10 text-destructive focus:text-destructive" onSelect={() => setDeleting(r)}><Trash2 className="me-2 h-4 w-4" />حذف العميل</DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>
                    </>
                )} />
            </div>

            {opened && <CustomerSheet row={opened} onClose={() => setOpened(null)} onContract={showContract} onEdit={() => { setEditing(opened); setOpened(null); }} />}
            {editing && <CustomerForm customer={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
            {contract && <Suspense fallback={null}><ContractDetailsDialog key={contract.id} contractId={contract.id} initialTab={contract.tab} onClose={() => setContract(null)} /></Suspense>}
            <AlertDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
                <AlertDialogContent dir="rtl">
                    <AlertDialogHeader className="text-start sm:text-start">
                        <AlertDialogTitle>حذف {deleting?.name}؟</AlertDialogTitle>
                        <AlertDialogDescription>{deleting?.contracts.some((c) => c.state !== "cancelled") ? "العميل ده عليه عقد شغال، فمش هينفع يتحذف غير بعد ما العقد يتقفل." : "هيختفي من قايمة العملاء، والعقود القديمة بتاعته بتفضل متسجلة."}</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="gap-2">
                        <AlertDialogCancel>رجوع</AlertDialogCancel>
                        {deleting && !deleting.contracts.some((c) => c.state !== "cancelled") && <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" disabled={remove.isPending} onClick={(e) => { e.preventDefault(); remove.mutate(deleting.id); }}>حذف العميل</AlertDialogAction>}
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </MainLayout>
    );
}
