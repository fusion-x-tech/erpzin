import React from "react";
import { ArrowLeftRight, Banknote, Check, Clock, CreditCard, ScrollText, Wallet } from "lucide-react";
import { Input } from "@/components/ui/input";
import { METHODS, needsReference, type Method, type PaymentInfo } from "@/services/agriPayments";
import { Field, inputClass } from "./shared";

interface Props {
    value: PaymentInfo; onChange: (v: PaymentInfo) => void; noAmount?: boolean;
    exclude?: Method[]; receiptLabel?: string; receiptOptional?: boolean;
}

const ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
    cash: Banknote, cheque: ScrollText, deferred: Clock, wallet: Wallet, card: CreditCard,
    transfer: ArrowLeftRight, bank_transfer: ArrowLeftRight,
};

export default function PaymentMethodFields({ value, onChange, noAmount, exclude = [], receiptLabel = "رقم الإيصال", receiptOptional }: Props) {
    const field = (key: keyof PaymentInfo, label: string, type = "text", optional = false) => (
        <Field label={optional ? label : `${label} *`}>
            <Input className={inputClass} type={type} placeholder={optional ? "تلقائي" : undefined} value={value[key]} onChange={(e) => onChange({ ...value, [key]: e.target.value })} />
        </Field>
    );

    return (
        <div className="space-y-3">
            <div role="radiogroup" aria-label="طريقة الدفع" className="grid grid-cols-[repeat(auto-fit,minmax(6.5rem,1fr))] gap-2">
                {(Object.keys(METHODS) as Method[]).filter((m) => !exclude.includes(m)).map((m) => {
                    const Icon = ICONS[m] ?? CreditCard;
                    const on = value.method === m;
                    return (
                        <button key={m} type="button" role="radio" aria-checked={on} onClick={() => onChange({ ...value, method: m })}
                            className={`relative flex flex-col items-center gap-1.5 rounded-xl border-2 bg-card px-2 py-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${on ? "border-emerald-600 bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200" : "hover:border-emerald-300"}`}>
                            {on && <Check className="absolute end-1.5 top-1.5 h-3.5 w-3.5" />}
                            <Icon className="h-5 w-5" />
                            {METHODS[m]}
                        </button>
                    );
                })}
            </div>
            {value.method === "deferred" ? (
                <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">مفيش تحصيل دلوقتي، المبلغ يفضل مستحق.</p>
            ) : noAmount ? (
                <p className="rounded-xl bg-muted px-3 py-2 text-sm text-muted-foreground">اكتب مبلغ المقدم علشان تظهر خانة رقم الإيصال.</p>
            ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                    {field("receipt_number", receiptLabel, "text", receiptOptional)}
                    {needsReference(value.method) && field("reference", "رقم العملية / المرجع")}
                    {value.method === "cheque" && (
                        <>
                            {field("cheque_number", "رقم الشيك")}
                            {field("cheque_date", "تاريخ الشيك", "date")}
                            {field("bank_name", "اسم البنك")}
                        </>
                    )}
                </div>
            )}
        </div>
    );
}