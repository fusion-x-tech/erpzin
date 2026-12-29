import React from "react";
import { useQuery } from "@tanstack/react-query";
import { Warehouse } from "lucide-react";
import { Button } from "@/components/ui/button";
import { agriService } from "@/services/AgriService";
import { fmt } from "@/services/agriPayments";
import { Empty } from "./shared";

/** مخزن الأرض: القطع اللي رجعت من العملاء ومتاحة للحجز، وكل قطعة بقيمتها واللي رجع للعميل عنها */
export default function LandStore({ onOpenContract }: { onOpenContract?: (contractId: number) => void }) {
    const query = useQuery({ queryKey: ["agri-locations"], queryFn: () => agriService.getLocations() });
    const groups = (query.data ?? []).filter((l) => l.returned_plots?.length);

    if (query.isLoading) return <div className="h-40 animate-pulse rounded-2xl bg-muted motion-reduce:animate-none" />;
    if (query.isError) return <Empty icon={Warehouse} title="تعذر تحميل المخزن" text="جرّب تاني." action={<Button variant="outline" onClick={() => query.refetch()}>إعادة المحاولة</Button>} />;
    if (!groups.length) return <Empty icon={Warehouse} title="مفيش أرض راجعة في المخزن" text="أي قطعة ترجع من عميل هتظهر هنا لحد ما تتحجز في عقد جديد." />;

    return (
        <div className="space-y-4">
            {groups.map((l) => (
                <section key={l.id} className="overflow-hidden rounded-2xl border">
                    <h3 className="flex flex-wrap justify-between gap-2 bg-muted/50 px-4 py-3 text-sm font-bold">
                        <span>{l.name}</span>
                        <span className="tabular-nums">{fmt(l.returned_plots.reduce((s, p) => s + p.feddan, 0))} فدان راجعة</span>
                    </h3>
                    {l.returned_plots.map((p) => (
                        <div key={p.id} className="flex flex-wrap items-center gap-x-6 gap-y-2 border-t px-4 py-3 text-sm">
                            <div className="min-w-40 flex-1">
                                <p className="font-bold">قطعة <bdi dir="ltr">{p.plot_number}</bdi>، {fmt(p.feddan)} فدان</p>
                                <p className="text-xs text-muted-foreground">رجعت من {p.customer_name ?? "—"} يوم {p.return_date ?? "—"}</p>
                            </div>
                            <p><span className="block text-xs text-muted-foreground">قيمتها في العقد</span><b className="tabular-nums">{fmt(p.value)}</b></p>
                            <p><span className="block text-xs text-muted-foreground">الراجع للعميل</span><b className="tabular-nums text-[#9A3B26] dark:text-[#E9A08D]">{fmt(p.refund_amount)}</b></p>
                            {onOpenContract && <Button variant="outline" className="h-10 rounded-xl" onClick={() => onOpenContract(p.contract_id)}>العقد</Button>}
                        </div>
                    ))}
                </section>
            ))}
        </div>
    );
}