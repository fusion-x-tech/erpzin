import React, { useCallback, useEffect, useRef, useState } from "react";
import { useReactToPrint } from "react-to-print";
import { METHODS, num, type Method } from "@/services/agriPayments";
import Receipt, { type ReceiptData } from "./Receipt";
import { EXACT } from "./printKit";
import { useCompany, usePrintSettings } from "./printSettings";
import Voucher from "./Voucher";

type Line = [string, React.ReactNode];

const methodLines = (p: any): Line[] => [
    ["طريقة الدفع", METHODS[(p.payment_method ?? p.method) as Method] ?? "—"],
    ...(p.reference ? [["المرجع", p.reference] as Line] : []),
    ...(p.cheque_number ? [["شيك رقم", p.cheque_number] as Line, ["تاريخ الشيك", p.cheque_date] as Line, ["البنك", p.bank_name] as Line] : []),
    ...(p.notes ? [["ملاحظات", p.notes] as Line] : []),
];

const base = (c: any) => ({ customer: c.customer?.name, contract: c.contract_number });

export const paymentReceipt = (c: any, row: any, p: any, number: number): ReceiptData => ({
    ...base(c), title: "إيصال تحصيل", amount: num(p.amount), date: p.paid_at, number: p.receipt_number, cashier: p.created_by_name,
    lines: [["عن", `قسط ${row.type === "services" ? "خدمات" : "محاصيل"} رقم ${number}`], ...methodLines(p)],
});

export const refundReceipt = (c: any, r: any): ReceiptData => {
    const row = c.refund_plan?.installments?.find((i: any) => i.id === r.refund_installment_id);
    return {
        ...base(c), direction: "out", title: "سند صرف استرجاع", amount: num(r.amount), date: r.refunded_at, number: r.receipt_number, cashier: r.created_by_name,
        lines: [["عن", row ? `قسط استرجاع رقم ${row.sequence}` : "استرجاع مبلغ من العقد"], ["الخزنة", r.treasury_name], ...methodLines(r)],
    };
};

/** المقدمات متسجلة على العقد نفسه، مش كدفعات أقساط */
export function downPayments(c: any): { key: string; label: string; amount: number; info: any; receipt: ReceiptData }[] {
    const services = num(c.services_down_amount);
    return ([
        ["crops", "مقدم المحاصيل", num(c.initial_payment_amount) - services, c.down_payment_info],
        ["services", "مقدم الخدمات", services, c.services_payment_info],
    ] as [string, string, number, any][])
        .filter(([, , amount]) => amount > 0.005)
        .map(([key, label, amount, info]) => ({
            key, label, amount, info,
            receipt: {
                ...base(c), title: "إيصال تحصيل", amount, date: c.created_at, number: info?.receipt_number,
                lines: [["عن", label], ...methodLines(info ?? { method: "cash" })],
            },
        }));
}

const PAGE = {
    A5: "@page { size: A5 landscape; margin: 10mm; }",
    A4: "@page { size: A4; margin: 10mm; }",
    roll: "@page { size: 80mm auto; margin: 3mm; }",
};

/** print(data) يطبع أي سند، و node لازم يتحط مرة واحدة في الشاشة */
export function useVoucherPrint() {
    const ref = useRef<HTMLDivElement>(null);
    const company = useCompany();
    const [settings, update] = usePrintSettings();
    const [data, setData] = useState<ReceiptData | null>(null);
    const run = useReactToPrint({
        contentRef: ref,
        documentTitle: data ? `${data.title} ${data.number ?? data.contract ?? ""}`.trim() : undefined,
        pageStyle: `${PAGE[settings.voucherPaper]} ${EXACT}`,
        onAfterPrint: () => setData(null),
    });
    const runRef = useRef(run);
    runRef.current = run;
    useEffect(() => { if (data) runRef.current(); }, [data]);
    // نسخة جديدة من الكائن: نفس السند يتطبع تاني حتى لو المتصفح ما بلغش بانتهاء الطباعة
    const print = useCallback((next: ReceiptData) => setData({ ...next }), []);

    const node = (
        <div className="hidden">
            <div ref={ref}>
                {data && (settings.voucherPaper === "roll" ? <Receipt data={data} company={company} />
                    : settings.voucherPaper === "A5" ? <Voucher data={data} company={company} ink={settings.ink} />
                        : <>
                            <Voucher data={data} company={company} ink={settings.ink} copy="نسخة العميل" />
                            <div className="my-[6mm] border-t border-dashed border-black/50" />
                            <Voucher data={data} company={company} ink={settings.ink} copy="نسخة الشركة" />
                        </>)}
            </div>
        </div>
    );
    return { print, node, settings, update };
}
