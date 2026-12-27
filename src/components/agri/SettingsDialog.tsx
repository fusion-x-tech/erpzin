import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check, MapPin, Pencil, Plus, Trash2, Wrench, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { agriService, apiErrorMessage } from "@/services/AgriService";
import { fmt, num } from "@/services/agriPayments";
import { Empty, inputClass, primaryClass } from "./shared";

export default function SettingsDialog({ onClose }: { onClose: () => void }) {
    const queryClient = useQueryClient();
    const locations = useQuery({ queryKey: ["agri-locations"], queryFn: () => agriService.getLocations() }).data ?? [];
    const services = useQuery({ queryKey: ["agri-services"], queryFn: () => agriService.getServices() }).data ?? [];
    const [name, setName] = useState("");
    const [total, setTotal] = useState("");
    const [service, setService] = useState("");
    const [edit, setEdit] = useState<{ kind: "location" | "service"; id: number; name: string; total: string } | null>(null);

    const run = async (action: () => Promise<unknown>, message: string) => {
        try {
            await action();
            toast.success(message);
            ["agri-locations", "agri-services"].forEach((k) => queryClient.invalidateQueries({ queryKey: [k] }));
            return true;
        } catch (e) {
            toast.error(apiErrorMessage(e, "تعذر تنفيذ العملية"));
            return false;
        }
    };

    const saveEdit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!edit || !edit.name.trim() || (edit.kind === "location" && num(edit.total) <= 0)) return;
        const n = edit.name.trim();
        const ok = await run(() => edit.kind === "location"
            ? agriService.updateLocation(edit.id, { name: n, total_feddan: num(edit.total) })
            : agriService.updateService(edit.id, { name: n, name_ar: n }), "تم التعديل");
        if (ok) setEdit(null);
    };

    const row = (kind: "location" | "service", id: number, label: string, detail: string, values: { name: string; total: string }, onDelete: () => void) =>
        edit && edit.kind === kind && edit.id === id ? (
            <form key={id} onSubmit={saveEdit} className="flex items-center gap-2 rounded-xl border-2 border-emerald-600 p-2">
                <Input autoFocus aria-label="الاسم" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} />
                {kind === "location" && <Input aria-label="إجمالي الفدادين" className="w-28" type="number" min={0} step="0.001" value={edit.total} onChange={(e) => setEdit({ ...edit, total: e.target.value })} />}
                <Button type="submit" size="icon" className={primaryClass} aria-label="حفظ"><Check className="h-4 w-4" /></Button>
                <Button type="button" size="icon" variant="ghost" aria-label="إلغاء التعديل" onClick={() => setEdit(null)}><X className="h-4 w-4" /></Button>
            </form>
        ) : (
            <div key={id} className="flex items-center gap-2 rounded-xl border p-3 text-sm">
                <span className="min-w-0 flex-1"><b className="block truncate">{label}</b>{detail && <span className="text-xs text-muted-foreground">{detail}</span>}</span>
                <Button size="icon" variant="ghost" aria-label="تعديل" onClick={() => setEdit({ kind, id, ...values })}><Pencil className="h-4 w-4" /></Button>
                <Button size="icon" variant="ghost" aria-label="حذف" onClick={() => window.confirm(`حذف "${label}"؟`) && onDelete()}><Trash2 className="h-4 w-4 text-destructive" /></Button>
            </div>
        );

    return (
        <Dialog open onOpenChange={(o) => !o && onClose()}>
            <DialogContent dir="rtl" className="max-h-[90vh] max-w-2xl overflow-y-auto">
                <DialogHeader className="pe-8 ps-8 text-start sm:text-start"><DialogTitle>المواقع والخدمات</DialogTitle></DialogHeader>
                <Tabs defaultValue="lands" dir="rtl">
                    <TabsList className="grid w-full grid-cols-2">
                        <TabsTrigger value="lands">الأراضي ({locations.length})</TabsTrigger>
                        <TabsTrigger value="services">الخدمات ({services.length})</TabsTrigger>
                    </TabsList>
                    <TabsContent value="lands" className="space-y-2">
                        <form className="grid gap-2 rounded-2xl bg-muted/50 p-3 sm:grid-cols-[2fr_1fr_auto]" onSubmit={async (e) => {
                            e.preventDefault();
                            if (!name.trim() || num(total) <= 0) return;
                            if (await run(() => agriService.createLocation({ name: name.trim(), total_feddan: num(total) }), "تمت الإضافة")) { setName(""); setTotal(""); }
                        }}>
                            <Input className={inputClass} aria-label="اسم المكان" placeholder="اسم المكان" value={name} onChange={(e) => setName(e.target.value)} />
                            <Input className={inputClass} aria-label="إجمالي الفدادين" type="number" min={0} step="0.001" placeholder="إجمالي الفدادين" value={total} onChange={(e) => setTotal(e.target.value)} />
                            <Button type="submit" className={`h-11 ${primaryClass}`} disabled={!name.trim() || num(total) <= 0}><Plus className="me-1 h-4 w-4" />إضافة</Button>
                        </form>
                        {locations.length === 0 && <Empty icon={MapPin} title="لسه مفيش أراضي" />}
                        {locations.map((l) => row("location", l.id, l.name, `${fmt(l.total_feddan)} فدان، متاح ${fmt(l.available_feddan)}`,
                            { name: l.name, total: String(l.total_feddan) }, () => run(() => agriService.deleteLocation(l.id), "تم الحذف")))}
                    </TabsContent>
                    <TabsContent value="services" className="space-y-2">
                        <form className="flex gap-2 rounded-2xl bg-muted/50 p-3" onSubmit={async (e) => {
                            e.preventDefault();
                            if (!service.trim()) return;
                            if (await run(() => agriService.createService({ name: service.trim(), name_ar: service.trim() }), "تمت الإضافة")) setService("");
                        }}>
                            <Input className={inputClass} aria-label="اسم الخدمة" placeholder="اسم الخدمة" value={service} onChange={(e) => setService(e.target.value)} />
                            <Button type="submit" className={`h-11 ${primaryClass}`} disabled={!service.trim()}><Plus className="me-1 h-4 w-4" />إضافة</Button>
                        </form>
                        {services.length === 0 && <Empty icon={Wrench} title="لسه مفيش خدمات" />}
                        {services.map((s) => row("service", s.id, s.name_ar || s.name, "", { name: s.name_ar || s.name, total: "" },
                            () => run(() => agriService.deleteService(s.id), "تم الحذف")))}
                    </TabsContent>
                </Tabs>
            </DialogContent>
        </Dialog>
    );
}