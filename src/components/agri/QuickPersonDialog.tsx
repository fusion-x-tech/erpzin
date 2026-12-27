import React, { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import api from "@/lib/api";
import { apiErrorMessage } from "@/services/AgriService";
import { Field, inputClass, primaryClass } from "./shared";

interface Props {
    type: "customer" | "representative"; branchId: string;
    onClose: () => void; onSaved: (id: number) => void;
}

export default function QuickPersonDialog({ type, branchId, onClose, onSaved }: Props) {
    const [f, setF] = useState({ name: "", phone: "", email: "", password: "" });
    const [show, setShow] = useState(false);
    const isRep = type === "representative";

    const save = useMutation({
        mutationFn: async () => {
            const base = { name: f.name.trim(), phone: f.phone.trim() || null, branch_id: branchId ? Number(branchId) : null };
            const res = isRep
                ? await api.post("/sales-representative", {
                    ...base, email: f.email.trim(), password: f.password, password_confirmation: f.password,
                    commission_rate: 0, active: true,
                })
                : await api.post("/customer", { ...base, email: f.email.trim() || null });
            return res.data?.data ?? res.data;
        },
        onSuccess: (person) => {
            if (!person?.id) return toast.error("تم الحفظ لكن تعذر تحديد الشخص الجديد");
            toast.success("تمت الإضافة");
            onSaved(person.id);
        },
        onError: (e) => toast.error(apiErrorMessage(e, "تعذرت الإضافة")),
    });

    const set = (key: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [key]: e.target.value });
    const invalid = !f.name.trim() || (isRep && (!f.email.trim() || f.password.length < 8));

    return (
        <Dialog open onOpenChange={(o) => !o && !save.isPending && onClose()}>
            <DialogContent className="sm:max-w-md" dir="rtl">
                <DialogHeader className="pe-8 ps-8 text-start sm:text-start"><DialogTitle>{isRep ? "إضافة مندوب مبيعات" : "إضافة عميل"}</DialogTitle></DialogHeader>
                <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (!invalid && !save.isPending) save.mutate(); }}>
                    <Field label="الاسم *"><Input autoFocus className={inputClass} value={f.name} onChange={set("name")} /></Field>
                    <Field label="رقم الهاتف"><Input className={`${inputClass} text-end`} dir="ltr" type="tel" value={f.phone} onChange={set("phone")} /></Field>
                    {isRep && (
                        <>
                            <Field label="البريد الإلكتروني *"><Input className={inputClass} dir="ltr" type="email" value={f.email} onChange={set("email")} /></Field>
                            <Field label="كلمة المرور *" hint={f.password && f.password.length < 8 ? `فاضل ${8 - f.password.length} حروف` : "8 أحرف على الأقل"}>
                                <div className="flex gap-2">
                                    <Input className={inputClass} dir="ltr" autoComplete="new-password" type={show ? "text" : "password"} value={f.password} onChange={set("password")} />
                                    <Button type="button" size="icon" variant="outline" className="h-11 w-11 shrink-0 rounded-xl" aria-label={show ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"} onClick={() => setShow(!show)}>
                                        {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                                    </Button>
                                </div>
                            </Field>
                        </>
                    )}
                    <Button type="submit" className={`h-11 w-full ${primaryClass}`} disabled={invalid || save.isPending}>
                        {save.isPending ? "جاري الحفظ..." : "حفظ واختيار"}
                    </Button>
                </form>
            </DialogContent>
        </Dialog>
    );
}