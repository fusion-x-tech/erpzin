import React, { useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useReactToPrint } from "react-to-print";
import { toast } from "sonner";
import {
  Sprout, Plus, MapPin, Eye, Printer, Ban, Wallet, Trash2, Pencil,
  Search, Ruler, Layers, BadgePercent, Users, FileText, CircleDollarSign,
} from "lucide-react";
import MainLayout from "@/components/layout/MainLayout";
import { useLanguage } from "@/contexts/LanguageContext";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import api from "@/lib/api";
import {
  agriService, apiErrorMessage, FREQUENCY_LABELS,
  type AgriContract, type PaymentFrequency,
} from "@/services/AgriService";

const fmt = (n: number) => Number(n || 0).toLocaleString("en-US", { maximumFractionDigits: 2 });
const num = (v: any) => Number(v) || 0;

interface CropRow { product_id: string; feddan: string; total_price: string }
interface PlotRow { agri_location_id: string; plot_number: string; feddan: string; crops: CropRow[] }
interface ServiceRow { agri_service_id: string; price: string }

type AgriPageMode = "overview" | "contracts" | "locations";

interface AgriInvestmentProps {
  mode?: AgriPageMode;
}

const AgriInvestment: React.FC<AgriInvestmentProps> = ({ mode = "overview" }) => {
  const { language } = useLanguage();
  const ar = language === "ar";
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [viewContract, setViewContract] = useState<AgriContract | null>(null);
  const [payAmounts, setPayAmounts] = useState<Record<number, string>>({});
  const [payPromised, setPayPromised] = useState<Record<number, string>>({});
  const printRef = useRef<HTMLDivElement>(null);

  // ---- form state ----
  const [customerId, setCustomerId] = useState("");
  const [repId, setRepId] = useState("");
  const [branchId, setBranchId] = useState("");
  const [treasuryId, setTreasuryId] = useState("");
  const [currencyId, setCurrencyId] = useState("");
  const [budget, setBudget] = useState("");
  const [paidAmount, setPaidAmount] = useState("");
  const [frequency, setFrequency] = useState<PaymentFrequency>("monthly");
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [plots, setPlots] = useState<PlotRow[]>([
    { agri_location_id: "", plot_number: "", feddan: "", crops: [{ product_id: "", feddan: "", total_price: "" }] },
  ]);
  const [serviceRows, setServiceRows] = useState<ServiceRow[]>([]);

  // ---- settings dialog state ----
  const [showSettings, setShowSettings] = useState(false);
  const [businessType, setBusinessType] = useState("general");
  const [locName, setLocName] = useState("");
  const [locTotal, setLocTotal] = useState("");
  const [svcName, setSvcName] = useState("");

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["agri-contracts"] });
    queryClient.invalidateQueries({ queryKey: ["agri-locations"] });
    queryClient.invalidateQueries({ queryKey: ["agri-services"] });
    queryClient.invalidateQueries({ queryKey: ["agri-settings"] });
  };

  const settingsQ = useQuery({ queryKey: ["agri-settings"], queryFn: () => agriService.getSettings() });
  const locationsQ = useQuery({ queryKey: ["agri-locations"], queryFn: () => agriService.getLocations() });
  const servicesQ = useQuery({ queryKey: ["agri-services"], queryFn: () => agriService.getServices() });
  const contractsQ = useQuery({
    queryKey: ["agri-contracts", search],
    queryFn: () => agriService.getContracts(search ? { search } : undefined),
  });
  const customersQ = useQuery({
    queryKey: ["agri-customers"],
    queryFn: async () => (await api.post("/customer/index", { page: 1, per_page: 200 })).data?.data ?? [],
  });
  const repsQ = useQuery({
    queryKey: ["agri-reps"],
    queryFn: async () => (await api.post("/sales-representative/index", { page: 1, per_page: 200 })).data?.data ?? [],
  });
  const branchesQ = useQuery({
    queryKey: ["agri-branches"],
    queryFn: async () => (await api.post("/branch/index", { page: 1, per_page: 200 })).data?.data ?? [],
  });
  const treasuriesQ = useQuery({
    queryKey: ["agri-treasuries"],
    queryFn: async () => (await api.post("/treasury/index", { page: 1, per_page: 200 })).data?.data ?? [],
  });
  const currenciesQ = useQuery({
    queryKey: ["agri-currencies"],
    queryFn: async () => (await api.post("/currency/index", { page: 1, per_page: 200 })).data?.data ?? [],
  });
  const productsQ = useQuery({
    queryKey: ["agri-products"],
    queryFn: async () => (await api.post("/product/index", { page: 1, per_page: 500 })).data?.data ?? [],
  });

  const contracts: AgriContract[] = contractsQ.data?.data ?? [];
  const locations = locationsQ.data ?? [];
  const services = servicesQ.data ?? [];

  // ---- live totals in the form ----
  const cropsTotal = useMemo(
    () => plots.reduce((s, p) => s + p.crops.reduce((a, c) => a + num(c.total_price), 0), 0),
    [plots]
  );
  const servicesTotal = useMemo(
    () => serviceRows.reduce((s, r) => s + num(r.price), 0),
    [serviceRows]
  );
  const grandTotal = cropsTotal + servicesTotal;
  const budgetNum = num(budget);
  const paidNum = num(paidAmount);
  const remaining = Math.max(grandTotal - paidNum, 0);
  const periods = FREQUENCY_LABELS[frequency].periods;

  const createMutation = useMutation({
    mutationFn: (payload: any) => agriService.createContract(payload),
    onSuccess: (c) => {
      toast.success(ar ? "تم إنشاء العقد بنجاح" : "Contract created");
      invalidate();
      setShowForm(false);
      setViewContract(c);
      resetForm();
    },
    onError: (e) => toast.error(apiErrorMessage(e, ar ? "تعذر إنشاء العقد" : "Failed to create contract")),
  });

  const cancelMutation = useMutation({
    mutationFn: (id: number) => agriService.cancelContract(id),
    onSuccess: () => { toast.success(ar ? "تم إلغاء العقد" : "Contract cancelled"); invalidate(); setViewContract(null); },
    onError: (e) => toast.error(apiErrorMessage(e, ar ? "تعذر إلغاء العقد" : "Failed to cancel")),
  });

  const payMutation = useMutation({
    mutationFn: ({ contractId, installmentId, amount, promisedAt }: { contractId: number; installmentId: number; amount: number; promisedAt?: string | null }) =>
      agriService.payInstallment(contractId, installmentId, amount, promisedAt || null),
    onSuccess: (c) => { toast.success(ar ? "تم تسجيل الدفعة" : "Payment recorded"); invalidate(); setViewContract(c); },
    onError: (e) => toast.error(apiErrorMessage(e, ar ? "تعذر تسجيل الدفعة" : "Failed to record payment")),
  });

  const settingsMutation = useMutation({
    mutationFn: () => agriService.updateSettings(businessType),
    onSuccess: () => { toast.success(ar ? "تم حفظ الإعدادات" : "Settings saved"); invalidate(); },
    onError: (e) => toast.error(apiErrorMessage(e, ar ? "تعذر الحفظ" : "Failed to save")),
  });

  const addLocationMutation = useMutation({
    mutationFn: () => agriService.createLocation({ name: locName, total_feddan: num(locTotal) }),
    onSuccess: () => { toast.success(ar ? "تمت إضافة المكان" : "Location added"); setLocName(""); setLocTotal(""); invalidate(); },
    onError: (e) => toast.error(apiErrorMessage(e, ar ? "تعذر إضافة المكان" : "Failed to add location")),
  });

  const addServiceMutation = useMutation({
    mutationFn: () => agriService.createService({ name: svcName, name_ar: svcName }),
    onSuccess: () => { toast.success(ar ? "تمت إضافة الخدمة" : "Service added"); setSvcName(""); invalidate(); },
    onError: (e) => toast.error(apiErrorMessage(e, ar ? "تعذر إضافة الخدمة" : "Failed to add service")),
  });

  const updateLocationMutation = useMutation({
    mutationFn: ({ id, name, total }: { id: number; name: string; total: number }) =>
      agriService.updateLocation(id, { name, total_feddan: total }),
    onSuccess: () => { toast.success(ar ? "تم تعديل المكان" : "Location updated"); invalidate(); },
    onError: (e) => toast.error(apiErrorMessage(e, ar ? "تعذر تعديل المكان" : "Failed to update location")),
  });

  const updateServiceMutation = useMutation({
    mutationFn: ({ id, name }: { id: number; name: string }) =>
      agriService.updateService(id, { name, name_ar: name }),
    onSuccess: () => { toast.success(ar ? "تم تعديل الخدمة" : "Service updated"); invalidate(); },
    onError: (e) => toast.error(apiErrorMessage(e, ar ? "تعذر تعديل الخدمة" : "Failed to update service")),
  });

  function resetForm() {
    setCustomerId(""); setRepId(""); setBranchId(""); setTreasuryId(""); setCurrencyId("");
    setBudget(""); setPaidAmount(""); setFrequency("monthly");
    setStartDate(new Date().toISOString().slice(0, 10));
    setPlots([{ agri_location_id: "", plot_number: "", feddan: "", crops: [{ product_id: "", feddan: "", total_price: "" }] }]);
    setServiceRows([]);
  }

  function updatePlot(i: number, field: keyof PlotRow, value: string) {
    setPlots((prev) => prev.map((p, idx) => (idx === i ? { ...p, [field]: value } : p)));
  }
  function updateCrop(pi: number, ci: number, field: keyof CropRow, value: string) {
    setPlots((prev) =>
      prev.map((p, idx) =>
        idx === pi ? { ...p, crops: p.crops.map((c, cidx) => (cidx === ci ? { ...c, [field]: value } : c)) } : p
      )
    );
  }
  function addCrop(pi: number) {
    setPlots((prev) => prev.map((p, idx) => (idx === pi ? { ...p, crops: [...p.crops, { product_id: "", feddan: "", total_price: "" }] } : p)));
  }
  function removeCrop(pi: number, ci: number) {
    setPlots((prev) => prev.map((p, idx) => (idx === pi ? { ...p, crops: p.crops.filter((_, cidx) => cidx !== ci) } : p)));
  }
  function addPlot() {
    setPlots((prev) => [...prev, { agri_location_id: "", plot_number: "", feddan: "", crops: [{ product_id: "", feddan: "", total_price: "" }] }]);
  }
  function removePlot(i: number) {
    setPlots((prev) => prev.filter((_, idx) => idx !== i));
  }

  function handleSubmit() {
    if (!customerId) return toast.error(ar ? "اختر العميل أولاً" : "Select customer first");
    if (!budget || num(budget) <= 0) return toast.error(ar ? "اكتب ميزانية العميل" : "Enter customer budget");
    for (const p of plots) {
      if (!p.agri_location_id || !p.plot_number.trim() || num(p.feddan) <= 0) {
        return toast.error(ar ? "كمّل بيانات القطعة: المكان ورقم القطعة والفدادين" : "Complete plot: location, number, feddans");
      }
      for (const c of p.crops) {
        if (!c.product_id || num(c.feddan) <= 0) {
          return toast.error(ar ? "كمّل بيانات المحصول: اختر المحصول وعدد الفدادين" : "Complete crop: product and feddans");
        }
      }
    }
    if (cropsTotal > budgetNum + 0.005) {
      return toast.error(ar ? "مجموع أسعار المحاصيل أكبر من الميزانية" : "Crops total exceeds budget");
    }
    if (paidNum > grandTotal + 0.005) {
      return toast.error(ar ? "المبلغ المدفوع أكبر من إجمالي العقد" : "Paid amount exceeds contract total");
    }

    createMutation.mutate({
      customer_id: Number(customerId),
      sales_representative_id: repId ? Number(repId) : null,
      branch_id: branchId ? Number(branchId) : null,
      treasury_id: treasuryId ? Number(treasuryId) : null,
      currency_id: currencyId ? Number(currencyId) : null,
      budget: budgetNum,
      paid_amount: paidNum,
      payment_frequency: frequency,
      start_date: startDate || null,
      plots: plots.map((p) => ({
        agri_location_id: Number(p.agri_location_id),
        plot_number: p.plot_number.trim(),
        feddan: num(p.feddan),
        crops: p.crops.map((c) => ({
          product_id: Number(c.product_id),
          feddan: num(c.feddan),
          total_price: num(c.total_price),
        })),
      })),
      services: serviceRows
        .filter((r) => r.agri_service_id)
        .map((r) => ({ agri_service_id: Number(r.agri_service_id), price: num(r.price) })),
    });
  }

  const handlePrint = useReactToPrint({ contentRef: printRef });

  const freqLabel = (f: string) =>
    FREQUENCY_LABELS[f as PaymentFrequency]
      ? (ar ? FREQUENCY_LABELS[f as PaymentFrequency].ar : FREQUENCY_LABELS[f as PaymentFrequency].en)
      : f;

  const isAgri = (settingsQ.data?.business_type ?? "general") === "agri_investment";
  const totalFeddans = locations.reduce((sum, loc) => sum + num(loc.total_feddan), 0);
  const bookedFeddans = locations.reduce((sum, loc) => sum + num(loc.used_feddan), 0);
  const availableFeddans = locations.reduce((sum, loc) => sum + num(loc.available_feddan), 0);
  const activeContracts = contracts.filter((contract) => contract.status === "active").length;
  const totalContractValue = contracts.reduce((sum, contract) => sum + num(contract.grand_total), 0);
  const totalCollected = contracts.reduce((sum, contract) => sum + num(contract.paid_amount), 0);

  return (
    <MainLayout>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-3xl font-bold text-foreground flex items-center gap-2">
              <Sprout className="h-8 w-8 text-green-600" />
              {mode === "locations"
                ? ar ? "الأراضي والمواقع" : "Lands & Locations"
                : mode === "contracts"
                  ? ar ? "عقود الاستثمار" : "Investment Contracts"
                  : ar ? "الاستثمار الزراعي" : "Agri Investment"}
            </h1>
            <p className="text-muted-foreground mt-1">
              {mode === "locations"
                ? ar ? "مساحات المواقع والحجوزات المتاحة لكل أرض" : "Location areas and available bookings"
                : mode === "contracts"
                  ? ar ? "إدارة عقود الحجز والمحاصيل والتحصيلات" : "Manage bookings, crops and collections"
                  : ar ? "ملخص الاستثمار الزراعي والتنقل السريع للأقسام" : "Agricultural investment overview and quick navigation"}
            </p>
          </div>
          <div className="flex gap-2">
            {mode === "locations" && (
              <Button variant="outline" onClick={() => setShowSettings(true)}>
                {ar ? "إدارة المواقع والخدمات" : "Manage locations & services"}
              </Button>
            )}
            {mode === "contracts" && (
              <Button onClick={() => setShowForm(true)}>
                <Plus className="h-4 w-4 me-2" />
                {ar ? "عقد جديد" : "New Contract"}
              </Button>
            )}
          </div>
        </div>

        {!isAgri && (
          <Card className="border-amber-300 bg-amber-50 dark:bg-amber-950/30">
            <CardContent className="py-3 text-sm">
              {ar
                ? "نوع النشاط الحالي في السيستم: عام. فعّل «استثمار زراعي» من زر الإعدادات بالأعلى لتظهر هذه الوحدة في القائمة وتُضبط واجهة السيستم على هذا الاحتياج."
                : "Current business type is General. Enable “Agri Investment” from Settings above so this module appears in the menu."}
            </CardContent>
          </Card>
        )}

        {mode === "overview" && (
          <>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
              {[
                { label: ar ? "المواقع" : "Locations", value: locations.length, icon: MapPin, accent: "text-emerald-600" },
                { label: ar ? "إجمالي الفدادين" : "Total feddans", value: fmt(totalFeddans), icon: Ruler, accent: "text-blue-600" },
                { label: ar ? "المحجوز" : "Booked", value: fmt(bookedFeddans), icon: Layers, accent: "text-amber-600" },
                { label: ar ? "المتاح" : "Available", value: fmt(availableFeddans), icon: Sprout, accent: "text-green-600" },
                { label: ar ? "العقود النشطة" : "Active contracts", value: activeContracts, icon: FileText, accent: "text-violet-600" },
              ].map(({ label, value, icon: Icon, accent }) => (
                <Card key={label} className="border-border/70 shadow-sm">
                  <CardContent className="flex items-center gap-3 p-4">
                    <span className={`rounded-xl bg-muted p-3 ${accent}`}><Icon className="h-5 w-5" /></span>
                    <div><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 text-xl font-bold">{value}</p></div>
                  </CardContent>
                </Card>
              ))}
            </div>
            <div className="grid gap-4 md:grid-cols-3">
              {[
                { label: ar ? "الأراضي والمواقع" : "Lands & locations", description: ar ? "مساحات الأرض والحجوزات المتاحة" : "Land areas and available bookings", path: "/agri-investment/locations", icon: MapPin },
                { label: ar ? "عقود الاستثمار" : "Investment contracts", description: ar ? "الحجوزات والعقود والتحصيلات" : "Bookings, contracts and collections", path: "/agri-investment/contracts", icon: FileText },
                { label: ar ? "إدارة المحاصيل" : "Crop catalog", description: ar ? "المحاصيل المتاحة للعقود" : "Crops available for contracts", path: "/inventory", icon: Sprout },
              ].map((item) => (
                <button key={item.path} type="button" onClick={() => navigate(item.path)} className="flex min-h-28 items-center gap-4 rounded-2xl border bg-card p-5 text-start shadow-sm transition hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-lg">
                  <item.icon className="h-8 w-8 text-green-600" />
                  <div><p className="font-bold">{item.label}</p><p className="mt-1 text-xs text-muted-foreground">{item.description}</p></div>
                </button>
              ))}
            </div>
          </>
        )}

        {mode === "locations" && (
        <div>
        {/* Locations overview */}
        <div className="grid gap-4 md:grid-cols-2">
          {locations.map((loc) => (
            <Card key={loc.id}>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-base">
                  <MapPin className="h-5 w-5 text-green-600" /> {loc.name}
                  <Badge variant="secondary">{fmt(loc.total_feddan)} {ar ? "فدان" : "feddan"}</Badge>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span>{ar ? "محجوز" : "Booked"}: <b>{fmt(loc.used_feddan)}</b></span>
                  <span>{ar ? "متاح" : "Available"}: <b className="text-green-700">{fmt(loc.available_feddan)}</b></span>
                </div>
                {loc.plots.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {loc.plots.map((p) => (
                      <Badge key={p.id} variant="outline">
                        {ar ? "قطعة" : "Plot"} {p.plot_number} — {fmt(p.feddan)} {ar ? "فدان" : ""} ({p.customer_name})
                      </Badge>
                    ))}
                  </div>
                ) : (
                  <p className="text-muted-foreground">{ar ? "لا توجد حجوزات بعد" : "No bookings yet"}</p>
                )}
              </CardContent>
            </Card>
          ))}
          {locations.length === 0 && (
            <Card>
              <CardContent className="py-6 text-sm text-muted-foreground">
                {ar ? "لا توجد أراضٍ بعد. أضف المكانين من زر الإعدادات." : "No lands yet. Add locations from Settings."}
              </CardContent>
            </Card>
          )}
        </div>
        </div>
        )}

        {/* Contracts table */}
        {mode === "contracts" && (
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <CardTitle>{ar ? "العقود" : "Contracts"}</CardTitle>
              <div className="relative w-64">
                <Search className="absolute start-2 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  className="ps-8"
                  placeholder={ar ? "ابحث برقم العقد أو اسم العميل..." : "Search contract # or customer..."}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {contractsQ.isLoading ? (
              <p className="text-sm text-muted-foreground">{ar ? "جاري التحميل..." : "Loading..."}</p>
            ) : contracts.length === 0 ? (
              <p className="text-sm text-muted-foreground">{ar ? "لا توجد عقود بعد" : "No contracts yet"}</p>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{ar ? "العقد" : "Contract"}</TableHead>
                      <TableHead>{ar ? "العميل" : "Customer"}</TableHead>
                      <TableHead>{ar ? "الأرض" : "Land"}</TableHead>
                      <TableHead>{ar ? "الإجمالي" : "Total"}</TableHead>
                      <TableHead>{ar ? "المدفوع" : "Paid"}</TableHead>
                      <TableHead>{ar ? "المتبقي" : "Remaining"}</TableHead>
                      <TableHead>{ar ? "الدفع" : "Payment"}</TableHead>
                      <TableHead>{ar ? "الحالة" : "Status"}</TableHead>
                      <TableHead>{ar ? "إجراءات" : "Actions"}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {contracts.map((c) => (
                      <TableRow key={c.id}>
                        <TableCell className="font-medium" dir="ltr">{c.contract_number}</TableCell>
                        <TableCell>{c.customer?.name}</TableCell>
                        <TableCell>
                          {c.plots.map((p) => `${p.location_name} — ${ar ? "قطعة" : "Plot"} ${p.plot_number} (${fmt(p.feddan)})`).join(" | ")}
                        </TableCell>
                        <TableCell>{fmt(c.grand_total)}</TableCell>
                        <TableCell>{fmt(c.paid_amount)}</TableCell>
                        <TableCell>{fmt(c.remaining_amount)}</TableCell>
                        <TableCell>{freqLabel(c.payment_frequency)}</TableCell>
                        <TableCell>
                          <Badge variant={c.status === "active" ? "default" : "destructive"}>
                            {c.status === "active" ? (ar ? "نشط" : "Active") : (ar ? "ملغي" : "Cancelled")}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex gap-1">
                            <Button size="sm" variant="outline" onClick={() => setViewContract(c)}>
                              <Eye className="h-4 w-4" />
                            </Button>
                            {c.status === "active" && (
                              <Button
                                size="sm"
                                variant="destructive"
                                onClick={() => {
                                  if (window.confirm(ar ? "إلغاء العقد؟ ستتحرر الفدادين المحجوزة." : "Cancel contract? Booked feddans will be released.")) {
                                    cancelMutation.mutate(c.id);
                                  }
                                }}
                              >
                                <Ban className="h-4 w-4" />
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
        )}
      </div>

      {/* ---------- New contract dialog ---------- */}
      <Dialog open={showForm} onOpenChange={setShowForm}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{ar ? "عقد استثمار زراعي جديد" : "New Agri Investment Contract"}</DialogTitle>
            <DialogDescription>
              {ar
                ? "اختر العميل والمندوب، اكتب الميزانية، ووزّع الفدادين على قطع مرقمة ومحاصيل بالسعر الإجمالي. الخدمات الثانوية برا الميزانية وتظهر في العقد."
                : "Select customer and rep, enter budget, distribute feddans over numbered plots and crops at total price. Secondary services are outside budget and show on the contract."}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-5">
            <div className="grid gap-3 md:grid-cols-3">
              <div>
                <Label>{ar ? "العميل (المستثمر) *" : "Customer (Investor) *"}</Label>
                <Select value={customerId} onValueChange={setCustomerId}>
                  <SelectTrigger><SelectValue placeholder={ar ? "اختر العميل" : "Select customer"} /></SelectTrigger>
                  <SelectContent>
                    {(customersQ.data ?? []).map((cu: any) => (
                      <SelectItem key={cu.id} value={String(cu.id)}>{cu.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>{ar ? "المندوب" : "Sales Rep"}</Label>
                <Select value={repId} onValueChange={setRepId}>
                  <SelectTrigger><SelectValue placeholder={ar ? "اختر المندوب" : "Select rep"} /></SelectTrigger>
                  <SelectContent>
                    {(repsQ.data ?? []).map((r: any) => (
                      <SelectItem key={r.id} value={String(r.id)}>{r.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>{ar ? "الفرع" : "Branch"}</Label>
                <Select value={branchId} onValueChange={setBranchId}>
                  <SelectTrigger><SelectValue placeholder={ar ? "اختر الفرع" : "Select branch"} /></SelectTrigger>
                  <SelectContent>
                    {(branchesQ.data ?? []).map((b: any) => (
                      <SelectItem key={b.id} value={String(b.id)}>{b.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>{ar ? "الخزنة (للمدفوع)" : "Treasury (for paid)"}</Label>
                <Select value={treasuryId} onValueChange={setTreasuryId}>
                  <SelectTrigger><SelectValue placeholder={ar ? "اختر الخزنة" : "Select treasury"} /></SelectTrigger>
                  <SelectContent>
                    {(treasuriesQ.data ?? []).map((t: any) => (
                      <SelectItem key={t.id} value={String(t.id)}>{t.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>{ar ? "العملة" : "Currency"}</Label>
                <Select value={currencyId} onValueChange={setCurrencyId}>
                  <SelectTrigger><SelectValue placeholder={ar ? "اختر العملة" : "Select currency"} /></SelectTrigger>
                  <SelectContent>
                    {(currenciesQ.data ?? []).map((cu: any) => (
                      <SelectItem key={cu.id} value={String(cu.id)}>{cu.code || cu.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>{ar ? "تاريخ بداية العقد" : "Start date"}</Label>
                <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
              </div>
            </div>

            <div className="grid gap-3 md:grid-cols-3 rounded-lg border p-3">
              <div>
                <Label>{ar ? "ميزانية العميل *" : "Customer budget *"}</Label>
                <Input type="number" min="0" value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="100000" />
              </div>
              <div>
                <Label>{ar ? "المدفوع مقدماً" : "Paid upfront"}</Label>
                <Input type="number" min="0" value={paidAmount} onChange={(e) => setPaidAmount(e.target.value)} placeholder="0" />
              </div>
              <div>
                <Label>{ar ? "نوع الدفع (تقسيم تلقائي)" : "Payment type (auto split)"}</Label>
                <Select value={frequency} onValueChange={(v) => setFrequency(v as PaymentFrequency)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {(Object.keys(FREQUENCY_LABELS) as PaymentFrequency[]).map((f) => (
                      <SelectItem key={f} value={f}>
                        {ar ? FREQUENCY_LABELS[f].ar : FREQUENCY_LABELS[f].en} ({FREQUENCY_LABELS[f].periods})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <p className="text-xs text-muted-foreground md:col-span-3">
                {ar ? "إجمالي المحاصيل" : "Crops total"}: <b>{fmt(cropsTotal)}</b> / {fmt(budgetNum)}
                {" — "}
                {ar ? "الخدمات الثانوية" : "Secondary services"}: <b>{fmt(servicesTotal)}</b>
                {" — "}
                {ar ? "إجمالي العقد" : "Contract total"}: <b>{fmt(grandTotal)}</b>
                {" — "}
                {ar ? "المتبقي ويتقسم على" : "Remaining split over"} {periods}: <b>{fmt(remaining)}</b>
                {cropsTotal > budgetNum && budgetNum > 0 && (
                  <span className="text-destructive"> — {ar ? "المحاصيل أكبر من الميزانية!" : "Crops exceed budget!"}</span>
                )}
              </p>
            </div>

            {/* Plots */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold flex items-center gap-2"><Ruler className="h-4 w-4" /> {ar ? "القطع (الأرض)" : "Plots (Land)"}</h3>
                <Button type="button" size="sm" variant="outline" onClick={addPlot}>
                  <Plus className="h-4 w-4 me-1" /> {ar ? "قطعة أخرى" : "Add plot"}
                </Button>
              </div>
              {plots.map((plot, pi) => (
                <div key={pi} className="rounded-lg border p-3 space-y-3">
                  <div className="grid gap-3 md:grid-cols-4">
                    <div>
                      <Label>{ar ? "المكان *" : "Location *"}</Label>
                      <Select value={plot.agri_location_id} onValueChange={(v) => updatePlot(pi, "agri_location_id", v)}>
                        <SelectTrigger><SelectValue placeholder={ar ? "اختر المكان" : "Select location"} /></SelectTrigger>
                        <SelectContent>
                          {locations.map((l) => (
                            <SelectItem key={l.id} value={String(l.id)}>
                              {l.name} ({ar ? "متاح" : "avail"} {fmt(l.available_feddan)})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div>
                      <Label>{ar ? "رقم القطعة *" : "Plot number *"}</Label>
                      <Input value={plot.plot_number} onChange={(e) => updatePlot(pi, "plot_number", e.target.value)} placeholder={ar ? "مثال: 2" : "e.g. 2"} />
                      <p className="text-[11px] text-muted-foreground mt-1">
                        {ar ? "الرقم ده هو اللي هيعرّف أرض العميل دي فين" : "This number identifies whose land this is"}
                      </p>
                    </div>
                    <div>
                      <Label>{ar ? "فدادين القطعة *" : "Plot feddans *"}</Label>
                      <Input type="number" min="0" step="0.001" value={plot.feddan} onChange={(e) => updatePlot(pi, "feddan", e.target.value)} />
                    </div>
                    <div className="flex items-end">
                      {plots.length > 1 && (
                        <Button type="button" size="sm" variant="destructive" onClick={() => removePlot(pi)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium flex items-center gap-1"><Layers className="h-4 w-4" /> {ar ? "محاصيل القطعة" : "Plot crops"}</span>
                      <Button type="button" size="sm" variant="outline" onClick={() => addCrop(pi)}>
                        <Plus className="h-4 w-4 me-1" /> {ar ? "محصول" : "Crop"}
                      </Button>
                    </div>
                    {plot.crops.map((crop, ci) => (
                      <div key={ci} className="grid gap-2 md:grid-cols-4">
                        <Select value={crop.product_id} onValueChange={(v) => updateCrop(pi, ci, "product_id", v)}>
                          <SelectTrigger><SelectValue placeholder={ar ? "اختر المحصول" : "Select crop"} /></SelectTrigger>
                          <SelectContent>
                            {(productsQ.data ?? []).map((p: any) => (
                              <SelectItem key={p.id} value={String(p.id)}>{p.name}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <Input type="number" min="0" step="0.001" placeholder={ar ? "فدادين المحصول" : "Crop feddans"} value={crop.feddan} onChange={(e) => updateCrop(pi, ci, "feddan", e.target.value)} />
                        <Input type="number" min="0" placeholder={ar ? "السعر الإجمالي" : "Total price"} value={crop.total_price} onChange={(e) => updateCrop(pi, ci, "total_price", e.target.value)} />
                        {plot.crops.length > 1 && (
                          <Button type="button" size="sm" variant="ghost" onClick={() => removeCrop(pi, ci)}>
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        )}
                      </div>
                    ))}
                    <p className="text-[11px] text-muted-foreground">
                      {ar ? "مجموع فدادين المحاصيل لازم يساوي فدادين القطعة" : "Crops feddans must equal plot feddans"}:{" "}
                      <b>{fmt(plot.crops.reduce((s, c) => s + num(c.feddan), 0))}</b> / <b>{fmt(num(plot.feddan))}</b>
                    </p>
                  </div>
                </div>
              ))}
            </div>

            {/* Secondary services */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold flex items-center gap-2"><BadgePercent className="h-4 w-4" /> {ar ? "الخدمات الثانوية (برا الميزانية، وتظهر في العقد)" : "Secondary services (outside budget, shown on contract)"}</h3>
                <Button
                  type="button" size="sm" variant="outline"
                  onClick={() => setServiceRows((prev) => [...prev, { agri_service_id: "", price: "" }])}
                >
                  <Plus className="h-4 w-4 me-1" /> {ar ? "خدمة" : "Service"}
                </Button>
              </div>
              {serviceRows.map((row, idx) => (
                <div key={idx} className="grid gap-2 md:grid-cols-3">
                  <Select
                    value={row.agri_service_id}
                    onValueChange={(v) => setServiceRows((prev) => prev.map((r, i) => (i === idx ? { ...r, agri_service_id: v } : r)))}
                  >
                    <SelectTrigger><SelectValue placeholder={ar ? "اختر الخدمة" : "Select service"} /></SelectTrigger>
                    <SelectContent>
                      {services.map((s) => (
                        <SelectItem key={s.id} value={String(s.id)}>{ar ? (s.name_ar || s.name) : s.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Input
                    type="number" min="0" placeholder={ar ? "السعر" : "Price"}
                    value={row.price}
                    onChange={(e) => setServiceRows((prev) => prev.map((r, i) => (i === idx ? { ...r, price: e.target.value } : r)))}
                  />
                  <Button type="button" size="sm" variant="ghost" onClick={() => setServiceRows((prev) => prev.filter((_, i) => i !== idx))}>
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              ))}
              {serviceRows.length === 0 && (
                <p className="text-xs text-muted-foreground">{ar ? "مفيش خدمات ثانوية. ضيف من زر «خدمة» أو من الإعدادات." : "No secondary services. Add one or define them in Settings."}</p>
              )}
            </div>

            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setShowForm(false)}>{ar ? "إلغاء" : "Cancel"}</Button>
              <Button onClick={handleSubmit} disabled={createMutation.isPending}>
                {createMutation.isPending ? (ar ? "جاري الحفظ..." : "Saving...") : (ar ? "إنشاء العقد" : "Create Contract")}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* ---------- Settings dialog ---------- */}
      <Dialog open={showSettings} onOpenChange={(open) => { setShowSettings(open); if (open && settingsQ.data) setBusinessType(settingsQ.data.business_type); }}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{ar ? "إعدادات الاستثمار الزراعي" : "Agri Investment Settings"}</DialogTitle>
            <DialogDescription>
              {ar ? "إدارة المواقع والأراضي والخدمات الثانوية الخاصة بالاستثمار الزراعي." : "Manage land locations and secondary agricultural investment services."}
            </DialogDescription>
          </DialogHeader>
          <Tabs defaultValue="lands">
          <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="lands">{ar ? "الأراضي" : "Lands"}</TabsTrigger>
              <TabsTrigger value="services">{ar ? "الخدمات الثانوية" : "Secondary Services"}</TabsTrigger>
            </TabsList>

            <TabsContent value="lands" className="space-y-3 pt-3">
              <div className="grid gap-2 md:grid-cols-3">
                <Input placeholder={ar ? "اسم المكان (مثال: المكان الأول)" : "Location name"} value={locName} onChange={(e) => setLocName(e.target.value)} />
                <Input type="number" min="0" placeholder={ar ? "إجمالي الفدادين (100)" : "Total feddans (100)"} value={locTotal} onChange={(e) => setLocTotal(e.target.value)} />
                <Button onClick={() => locName && num(locTotal) > 0 && addLocationMutation.mutate()} disabled={addLocationMutation.isPending}>
                  <Plus className="h-4 w-4 me-1" /> {ar ? "إضافة مكان" : "Add location"}
                </Button>
              </div>
              <div className="space-y-2">
                {locations.map((l) => (
                  <div key={l.id} className="flex items-center justify-between rounded border p-2 text-sm">
                    <span><b>{l.name}</b> — {fmt(l.total_feddan)} {ar ? "فدان" : "feddan"} ({ar ? "متاح" : "avail"} {fmt(l.available_feddan)})</span>
                    <div className="flex items-center gap-1">
                      <Button size="sm" variant="ghost" title={ar ? "تعديل المكان" : "Edit location"} onClick={() => {
                        const name = window.prompt(ar ? "اسم المكان" : "Location name", l.name);
                        if (!name?.trim()) return;
                        const totalText = window.prompt(ar ? "إجمالي الفدادين" : "Total feddans", String(l.total_feddan));
                        if (totalText === null) return;
                        const total = num(totalText);
                        if (total <= 0) return toast.error(ar ? "عدد الفدادين غير صحيح" : "Invalid feddans");
                        updateLocationMutation.mutate({ id: l.id, name: name.trim(), total });
                      }}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => {
                        if (window.confirm(ar ? "حذف المكان؟" : "Delete location?")) {
                          agriService.deleteLocation(l.id).then(() => { toast.success(ar ? "تم الحذف" : "Deleted"); invalidate(); }).catch((e) => toast.error(apiErrorMessage(e, "Error")));
                        }
                      }}>
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  </div>
                ))}
                {locations.length === 0 && <p className="text-sm text-muted-foreground">{ar ? "لا توجد أماكن بعد" : "No locations yet"}</p>}
              </div>
            </TabsContent>

            <TabsContent value="services" className="space-y-3 pt-3">
              <div className="flex gap-2">
                <Input placeholder={ar ? "اسم الخدمة الثانوية" : "Secondary service name"} value={svcName} onChange={(e) => setSvcName(e.target.value)} />
                <Button onClick={() => svcName.trim() && addServiceMutation.mutate()} disabled={addServiceMutation.isPending}>
                  <Plus className="h-4 w-4 me-1" /> {ar ? "إضافة خدمة" : "Add service"}
                </Button>
              </div>
              <div className="space-y-2">
                {services.map((s) => (
                  <div key={s.id} className="flex items-center justify-between rounded border p-2 text-sm">
                    <span>{ar ? (s.name_ar || s.name) : s.name}</span>
                    <div className="flex items-center gap-1">
                      <Button size="sm" variant="ghost" title={ar ? "تعديل الخدمة" : "Edit service"} onClick={() => {
                        const name = window.prompt(ar ? "اسم الخدمة" : "Service name", ar ? (s.name_ar || s.name) : s.name);
                        if (name?.trim()) updateServiceMutation.mutate({ id: s.id, name: name.trim() });
                      }}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => {
                        if (window.confirm(ar ? "حذف الخدمة؟" : "Delete service?")) {
                          agriService.deleteService(s.id).then(() => { toast.success(ar ? "تم الحذف" : "Deleted"); invalidate(); }).catch((e) => toast.error(apiErrorMessage(e, "Error")));
                        }
                      }}>
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  </div>
                ))}
                {services.length === 0 && <p className="text-sm text-muted-foreground">{ar ? "لا توجد خدمات بعد. ضيف الـ6 خدمات الثابتين هنا." : "No services yet. Add the 6 fixed services here."}</p>}
              </div>
            </TabsContent>
          </Tabs>
        </DialogContent>
      </Dialog>

      {/* ---------- View / print contract ---------- */}
      <Dialog open={!!viewContract} onOpenChange={(o) => !o && setViewContract(null)}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {ar ? "عقد" : "Contract"} <span dir="ltr">{viewContract?.contract_number}</span>
            </DialogTitle>
            <DialogDescription>{viewContract?.customer?.name} — {freqLabel(viewContract?.payment_frequency ?? "")}</DialogDescription>
          </DialogHeader>

          {viewContract && (
            <div className="space-y-5">
              <div className="grid gap-2 text-sm md:grid-cols-3">
                <div>{ar ? "العميل" : "Customer"}: <b>{viewContract.customer?.name}</b></div>
                <div>{ar ? "المندوب" : "Rep"}: <b>{viewContract.sales_representative?.name ?? "—"}</b></div>
                <div>{ar ? "الميزانية" : "Budget"}: <b>{fmt(viewContract.budget)}</b></div>
                <div>{ar ? "إجمالي المحاصيل" : "Crops total"}: <b>{fmt(viewContract.crops_total)}</b></div>
                <div>{ar ? "الخدمات الثانوية" : "Secondary services"}: <b>{fmt(viewContract.services_total)}</b></div>
                <div>{ar ? "إجمالي العقد" : "Contract total"}: <b>{fmt(viewContract.grand_total)}</b></div>
                <div>{ar ? "المدفوع" : "Paid"}: <b>{fmt(viewContract.paid_amount)}</b></div>
                <div>{ar ? "المتبقي" : "Remaining"}: <b>{fmt(viewContract.remaining_amount)}</b></div>
                <div>{ar ? "تاريخ البداية" : "Start date"}: <b>{viewContract.start_date ?? "—"}</b></div>
              </div>

              {viewContract.plots.map((p) => (
                <div key={p.id} className="rounded border p-3">
                  <p className="font-semibold text-sm mb-2">
                    <MapPin className="inline h-4 w-4 me-1" />
                    {p.location_name} — {ar ? "قطعة رقم" : "Plot"} {p.plot_number} ({fmt(p.feddan)} {ar ? "فدان" : "feddan"}) — {viewContract.customer?.name}
                  </p>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{ar ? "المحصول" : "Crop"}</TableHead>
                        <TableHead>{ar ? "الفدادين" : "Feddans"}</TableHead>
                        <TableHead>{ar ? "السعر الإجمالي" : "Total price"}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {p.crops.map((c) => (
                        <TableRow key={c.id}>
                          <TableCell>{c.product_name}</TableCell>
                          <TableCell>{fmt(c.feddan)}</TableCell>
                          <TableCell>{fmt(c.total_price)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              ))}

              {viewContract.services.length > 0 && (
                <div className="rounded border p-3">
                  <p className="font-semibold text-sm mb-2">{ar ? "الخدمات الثانوية" : "Secondary services"}</p>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{ar ? "الخدمة" : "Service"}</TableHead>
                        <TableHead>{ar ? "السعر" : "Price"}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {viewContract.services.map((s) => (
                        <TableRow key={s.id}>
                          <TableCell>{s.service_name}</TableCell>
                          <TableCell>{fmt(s.price)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}

              <div>
                <h4 className="font-semibold text-sm mb-2 flex items-center gap-1"><Wallet className="h-4 w-4" /> {ar ? "جدول الدفع" : "Payment schedule"} ({freqLabel(viewContract.payment_frequency)})</h4>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>#</TableHead>
                      <TableHead>{ar ? "الاستحقاق" : "Due date"}</TableHead>
                      <TableHead>{ar ? "القيمة" : "Amount"}</TableHead>
                      <TableHead>{ar ? "المدفوع" : "Paid"}</TableHead>
                      <TableHead>{ar ? "المتبقي" : "Remaining"}</TableHead>
                      <TableHead>{ar ? "الحالة" : "Status"}</TableHead>
                      {viewContract.status === "active" && <TableHead>{ar ? "تسجيل دفعة" : "Record payment"}</TableHead>}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {viewContract.installments.map((ins) => (
                      <React.Fragment key={ins.id}>
                      <TableRow>
                        <TableCell>{ins.sequence}</TableCell>
                        <TableCell>
                          {ins.due_date}
                          {ins.is_extension && (
                            <Badge variant="outline" className="ms-1 border-amber-500 text-amber-600">
                              {ar ? "تمديد" : "Extension"}
                            </Badge>
                          )}
                          {ins.promised_at && (
                            <div className="text-xs text-amber-600">
                              {ar ? "وعد بالسداد" : "Promised"}: {ins.promised_at}
                            </div>
                          )}
                          {ins.note && <div className="text-xs text-muted-foreground">{ins.note}</div>}
                        </TableCell>
                        <TableCell>{fmt(ins.amount)}</TableCell>
                        <TableCell>{fmt(ins.paid_amount)}</TableCell>
                        <TableCell>{fmt(ins.remaining)}</TableCell>
                        <TableCell>
                          <Badge variant={ins.status === "paid" ? "default" : ins.status === "partial" ? "secondary" : "outline"}>
                            {ins.status === "paid" ? (ar ? "مدفوع" : "Paid") : ins.status === "partial" ? (ar ? "جزئي" : "Partial") : ins.status === "cancelled" ? (ar ? "ملغي" : "Cancelled") : (ar ? "مستحق" : "Pending")}
                          </Badge>
                        </TableCell>
                        {viewContract.status === "active" && (
                          <TableCell>
                            {ins.remaining > 0 && ins.status !== "cancelled" ? (
                              <div className="flex flex-wrap items-center gap-1">
                                <Input
                                  type="number" min="0" className="w-28"
                                  placeholder={fmt(ins.remaining)}
                                  value={payAmounts[ins.id] ?? ""}
                                  onChange={(e) => setPayAmounts((prev) => ({ ...prev, [ins.id]: e.target.value }))}
                                />
                                <Input
                                  type="date" className="w-40"
                                  title={ar ? "موعد الوعد بالسداد / التذكير (عند الدفع الجزئي)" : "Promised payment / reminder date (for partial payments)"}
                                  value={payPromised[ins.id] ?? ""}
                                  onChange={(e) => setPayPromised((prev) => ({ ...prev, [ins.id]: e.target.value }))}
                                />
                                <Button
                                  size="sm"
                                  disabled={payMutation.isPending}
                                  onClick={() => {
                                    const amount = num(payAmounts[ins.id] ?? ins.remaining);
                                    if (amount <= 0) return toast.error(ar ? "اكتب قيمة الدفعة" : "Enter amount");
                                    payMutation.mutate({ contractId: viewContract.id, installmentId: ins.id, amount, promisedAt: payPromised[ins.id] || null });
                                  }}
                                >
                                  {ar ? "دفع" : "Pay"}
                                </Button>
                              </div>
                            ) : (
                              <span className="text-xs text-muted-foreground">—</span>
                            )}
                          </TableCell>
                        )}
                      </TableRow>
                      {(ins.payments?.length ?? 0) > 0 && (
                        <TableRow>
                          <TableCell colSpan={viewContract.status === "active" ? 7 : 6} className="bg-muted/40">
                            <div className="space-y-1 text-xs">
                              <span className="font-semibold">{ar ? "تاريخ التحصيلات" : "Collections history"}:</span>
                              {ins.payments!.map((p) => (
                                <div key={p.id} className="flex flex-wrap gap-x-3">
                                  <span>{p.paid_at ?? "—"}</span>
                                  <span className="font-semibold">{fmt(p.amount)}</span>
                                  {p.notes && <span className="text-muted-foreground">{p.notes}</span>}
                                </div>
                              ))}
                            </div>
                          </TableCell>
                        </TableRow>
                      )}
                      </React.Fragment>
                    ))}
                  </TableBody>
                </Table>
                {viewContract.installments.length === 0 && (
                  <p className="text-sm text-muted-foreground mt-2">{ar ? "لا توجد أقساط — العقد مدفوع بالكامل." : "No installments — contract fully paid."}</p>
                )}
              </div>

              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => handlePrint()}>
                  <Printer className="h-4 w-4 me-2" /> {ar ? "طباعة العقد" : "Print Contract"}
                </Button>
                <Button onClick={() => setViewContract(null)}>{ar ? "إغلاق" : "Close"}</Button>
              </div>

              {/* Printable contract */}
              <div className="hidden">
                <div ref={printRef} className="p-8 bg-white text-black" style={{ direction: ar ? "rtl" : "ltr", fontFamily: "Arial, sans-serif" }}>
                  <div className="border-b-4 border-green-700 pb-4 mb-6 text-center">
                    <div className="text-3xl font-bold text-green-800">{ar ? "عقد استثمار زراعي" : "AGRICULTURAL INVESTMENT CONTRACT"}</div>
                    <div className="mt-1 font-mono" dir="ltr">{viewContract.contract_number}</div>
                    <div className="text-sm text-gray-600 mt-1">{ar ? "تاريخ العقد" : "Date"}: {viewContract.start_date} — {viewContract.created_at}</div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-sm mb-6">
                    <div>{ar ? "العميل / المستثمر" : "Customer / Investor"}: <b>{viewContract.customer?.name}</b></div>
                    <div>{ar ? "المندوب" : "Sales Rep"}: <b>{viewContract.sales_representative?.name ?? "—"}</b></div>
                    <div>{ar ? "الفرع" : "Branch"}: <b>{viewContract.branch ?? "—"}</b></div>
                    <div>{ar ? "طريقة الدفع" : "Payment"}: <b>{freqLabel(viewContract.payment_frequency)}</b></div>
                  </div>

                  {viewContract.plots.map((p) => (
                    <div key={p.id} className="mb-5">
                      <div className="font-bold bg-gray-100 p-2 rounded">
                        {p.location_name} — {ar ? "قطعة رقم" : "Plot"} {p.plot_number} — {fmt(p.feddan)} {ar ? "فدان" : "feddan"} — {viewContract.customer?.name}
                      </div>
                      <table className="w-full text-sm mt-2 border">
                        <thead>
                          <tr className="bg-gray-50">
                            <th className="border p-2 text-start">{ar ? "المحصول" : "Crop"}</th>
                            <th className="border p-2 text-start">{ar ? "الفدادين" : "Feddans"}</th>
                            <th className="border p-2 text-start">{ar ? "السعر الإجمالي" : "Total price"}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {p.crops.map((c) => (
                            <tr key={c.id}>
                              <td className="border p-2">{c.product_name}</td>
                              <td className="border p-2">{fmt(c.feddan)}</td>
                              <td className="border p-2">{fmt(c.total_price)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ))}

                  <div className="text-sm space-y-1 mb-5">
                    <div>{ar ? "ميزانية العميل" : "Customer budget"}: <b>{fmt(viewContract.budget)}</b></div>
                    <div>{ar ? "إجمالي المحاصيل" : "Crops total"}: <b>{fmt(viewContract.crops_total)}</b></div>
                    <div>{ar ? "إجمالي الخدمات الثانوية" : "Secondary services total"}: <b>{fmt(viewContract.services_total)}</b></div>
                    <div>{ar ? "إجمالي العقد" : "Contract total"}: <b>{fmt(viewContract.grand_total)}</b></div>
                    <div>{ar ? "المدفوع" : "Paid"}: <b>{fmt(viewContract.paid_amount)}</b> — {ar ? "المتبقي" : "Remaining"}: <b>{fmt(viewContract.remaining_amount)}</b></div>
                  </div>

                  {viewContract.services.length > 0 && (
                    <div className="mb-5">
                      <div className="font-bold bg-gray-100 p-2 rounded">{ar ? "الخدمات الثانوية" : "Secondary services"}</div>
                      <table className="w-full text-sm mt-2 border">
                        <thead>
                          <tr className="bg-gray-50">
                            <th className="border p-2 text-start">{ar ? "الخدمة" : "Service"}</th>
                            <th className="border p-2 text-start">{ar ? "السعر" : "Price"}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {viewContract.services.map((s) => (
                            <tr key={s.id}>
                              <td className="border p-2">{s.service_name}</td>
                              <td className="border p-2">{fmt(s.price)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {viewContract.installments.length > 0 && (
                    <div className="mb-6">
                      <div className="font-bold bg-gray-100 p-2 rounded">{ar ? "جدول الدفع" : "Payment schedule"} ({freqLabel(viewContract.payment_frequency)})</div>
                      <table className="w-full text-sm mt-2 border">
                        <thead>
                          <tr className="bg-gray-50">
                            <th className="border p-2 text-start">#</th>
                            <th className="border p-2 text-start">{ar ? "الاستحقاق" : "Due date"}</th>
                            <th className="border p-2 text-start">{ar ? "القيمة" : "Amount"}</th>
                            <th className="border p-2 text-start">{ar ? "الحالة" : "Status"}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {viewContract.installments.map((ins) => (
                            <tr key={ins.id}>
                              <td className="border p-2">{ins.sequence}</td>
                              <td className="border p-2">{ins.due_date}</td>
                              <td className="border p-2">{fmt(ins.amount)}</td>
                              <td className="border p-2">{ins.status}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-8 mt-10 text-sm">
                    <div className="border-t pt-2">{ar ? "توقيع العميل" : "Customer signature"}</div>
                    <div className="border-t pt-2">{ar ? "توقيع الشركة" : "Company signature"}</div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </MainLayout>
  );
};

export default AgriInvestment;
