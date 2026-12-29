import React, { lazy, Suspense, useState } from "react";
import { useNavigate } from "react-router-dom";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowUpLeft,
  Building2,
  CalendarDays,
  CheckCircle2,
  Clock3,
  FileText,
  Leaf,
  MapPin,
  Plus,
  Search,
  Settings2,
  Sprout,
  Wallet,
  X,
  TrendingUp,
  CircleDollarSign,
  Undo2,
  Warehouse,
} from "lucide-react";

import MainLayout from "@/components/layout/MainLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useDebounce } from "@/hooks/use-debounce";
import { agriService, type AgriAgendaRow } from "@/services/AgriService";
import { useAgriCan } from "@/components/agri/usePermission";
import type { ContractTab } from "@/components/agri/ContractDetailsDialog";
import LandMap, { type Parcel } from "@/components/agri/LandMap";
import LandStore from "@/components/agri/LandStore";
import SeasonStrip, { isLate } from "@/components/agri/SeasonStrip";
import { Empty, Segmented } from "@/components/agri/shared";
import { fmt, num, today } from "@/services/agriPayments";

const ContractFormDialog = lazy(() => import("@/components/agri/ContractFormDialog"));
const ContractDetailsDialog = lazy(() => import("@/components/agri/ContractDetailsDialog"));
const SettingsDialog = lazy(() => import("@/components/agri/SettingsDialog"));

const PER_PAGE = 20;

type Mode = "overview" | "contracts" | "locations";
type Status = "all" | "active" | "refunding" | "cancelled";
type Agenda = "overdue" | "soon" | "refunds_due";

const TITLES: Record<Mode, string> = {
  overview: "الاستثمار الزراعي",
  contracts: "عقود الاستثمار",
  locations: "الأراضي والمواقع",
};

const daysFromToday = (date: string) =>
  Math.round((Date.parse(date) - Date.parse(today())) / 86400000);

const when = (d: number) =>
  d < 0
    ? `متأخر ${-d} يوم`
    : d === 0
      ? "مستحق اليوم"
      : `بعد ${d} يوم`;

const money = (value: unknown) => fmt(value);

const cardClass =
  "rounded-2xl border border-slate-200/80 bg-white shadow-sm transition-colors duration-200";

const primaryButton =
  "bg-[#174C3C] text-white hover:bg-[#103B2F] shadow-sm";

function Skeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {[1, 2, 3].map((item) => (
        <div
          key={item}
          className="h-28 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none"
        />
      ))}
    </div>
  );
}

function SectionTitle({
  title,
  description,
  icon: Icon,
  action,
}: {
  title: string;
  description?: string;
  icon: React.ElementType;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#EAF3ED] text-[#174C3C]">
          <Icon className="h-5 w-5" />
        </div>

        <div>
          <h2 className="text-base font-extrabold text-slate-800 sm:text-lg">
            {title}
          </h2>
          {description && (
            <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
              {description}
            </p>
          )}
        </div>
      </div>

      {action}
    </div>
  );
}

function MetricCard({
  title,
  value,
  description,
  icon: Icon,
  tone = "green",
  loading = false,
}: {
  title: string;
  value: string;
  description: string;
  icon: React.ElementType;
  tone?: "green" | "blue" | "orange" | "purple";
  loading?: boolean;
}) {
  const tones = {
    green: {
      icon: "bg-[#E9F3EC] text-[#246344]",
      border: "group-hover:border-[#80AA8D]",
    },
    blue: {
      icon: "bg-blue-50 text-blue-700",
      border: "group-hover:border-blue-300",
    },
    orange: {
      icon: "bg-orange-50 text-orange-700",
      border: "group-hover:border-orange-300",
    },
    purple: {
      icon: "bg-violet-50 text-violet-700",
      border: "group-hover:border-violet-300",
    },
  };

  return (
    <article
      className={`group rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition-[border-color,box-shadow] duration-200 hover:shadow-md sm:p-5 ${tones[tone].border}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-slate-500">{title}</p>

          {loading ? (
            <div className="mt-3 h-8 w-28 animate-pulse rounded-lg bg-slate-100" />
          ) : (
            <p className="mt-2 truncate text-2xl font-black tracking-tight text-slate-900 sm:text-3xl">
              {value}
            </p>
          )}

          <p className="mt-2 text-xs text-slate-400">{description}</p>
        </div>

        <div
          className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl ${tones[tone].icon}`}
        >
          <Icon className="h-6 w-6" />
        </div>
      </div>
    </article>
  );
}

/** بطاقة الأرض وتوزيع القطع */
function LandCard({ land }: { land: any }) {
  const [picked, setPicked] = useState<Parcel["key"] | null>(null);

  const plots = land.plots ?? [];

  const parcels: Parcel[] = [
    ...plots.map((p: any) => ({
      key: p.id,
      label: `قطعة ${p.plot_number}`,
      area: num(p.feddan),
    })),
    {
      key: "free",
      label: "متاح",
      area: num(land.available_feddan),
      free: true,
    },
  ];

  const plot = plots.find((p: any) => p.id === picked);

  const used = num(land.used_feddan);
  const available = num(land.available_feddan);
  const total = num(land.total_feddan);

  const percentage =
    total > 0 ? Math.min(100, Math.max(0, (used / total) * 100)) : 0;

  return (
    <article className={`${cardClass} overflow-hidden`}>
      <div className="border-b border-slate-100 p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#EAF3ED] text-[#174C3C]">
              <Building2 className="h-5 w-5" />
            </div>

            <div className="min-w-0">
              <h3 className="truncate text-base font-extrabold text-slate-800">
                {land.name}
              </h3>
              <p className="mt-1 text-xs text-slate-400">
                {plots.length} قطعة مسجلة
              </p>
            </div>
          </div>

          <span className="shrink-0 rounded-lg bg-[#EAF3ED] px-2.5 py-1.5 text-xs font-bold text-[#246344]">
            {available > 0 ? "متاح للحجز" : "مكتمل"}
          </span>
        </div>

        <div className="mt-5 grid grid-cols-3 gap-2">
          <div className="rounded-xl bg-slate-50 p-3">
            <p className="text-[11px] text-slate-500">الإجمالي</p>
            <p className="mt-1 text-lg font-black text-slate-800">
              {money(total)}
            </p>
            <p className="text-[10px] text-slate-400">فدان</p>
          </div>

          <div className="rounded-xl bg-[#F0F7F2] p-3">
            <p className="text-[11px] text-[#477B58]">محجوز</p>
            <p className="mt-1 text-lg font-black text-[#246344]">
              {money(used)}
            </p>
            <p className="text-[10px] text-slate-400">فدان</p>
          </div>

          <div className="rounded-xl bg-blue-50 p-3">
            <p className="text-[11px] text-blue-600">متاح</p>
            <p className="mt-1 text-lg font-black text-blue-800">
              {money(available)}
            </p>
            <p className="text-[10px] text-slate-400">فدان</p>
          </div>
        </div>

        <div className="mt-4">
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="text-slate-500">نسبة استغلال الأرض</span>
            <b className="text-[#246344]">
              {percentage.toFixed(0)}%
            </b>
          </div>

          <div
            className="h-2 overflow-hidden rounded-full bg-slate-100"
            role="progressbar"
            aria-label="نسبة استغلال الأرض"
            aria-valuenow={percentage}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className="h-full rounded-full bg-[#2F7D4F] transition-[width]"
              style={{ width: `${percentage}%` }}
            />
          </div>
        </div>
      </div>

      <div className="space-y-3 p-4 sm:p-5">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-bold text-slate-700">
            توزيع قطع الأرض
          </h4>
          <span className="text-[11px] text-slate-400">
            اضغط على قطعة للتفاصيل
          </span>
        </div>

        <div className="overflow-hidden rounded-xl border border-slate-100 bg-[#F8FAF8] p-2">
          <LandMap
            parcels={parcels}
            selected={picked}
            onSelect={(p) => setPicked(p.key)}
          />
        </div>

        <div
          aria-live="polite"
          className="min-h-[68px] rounded-xl border border-[#E5EEE7] bg-[#F4F8F4] p-3 text-sm"
        >
          {plot ? (
            <>
              <div className="flex items-center gap-2 font-bold text-[#174C3C]">
                <CheckCircle2 className="h-4 w-4" />
                تفاصيل القطعة {plot.plot_number}
              </div>

              <p className="mt-2 text-slate-600">
                العميل:{" "}
                <b className="text-slate-800">
                  {plot.customer_name || "عميل غير محدد"}
                </b>
                {" · "}
                المساحة: <b>{money(plot.feddan)} فدان</b>

                {plot.contract_number && (
                  <>
                    {" · "}
                    العقد:{" "}
                    <bdi dir="ltr" className="font-bold">
                      {plot.contract_number}
                    </bdi>
                  </>
                )}
              </p>
            </>
          ) : picked === "free" ? (
            <p className="font-medium text-[#246344]">
              المساحة المتاحة للحجز: {money(available)} فدان.
            </p>
          ) : (
            <p className="py-2 text-center text-xs text-slate-400">
              اختار قطعة من الخريطة لمعرفة بيانات العميل والعقد.
            </p>
          )}
        </div>
      </div>
    </article>
  );
}

export default function AgriInvestment({
  mode = "overview",
}: {
  mode?: Mode;
}) {
  const navigate = useNavigate();

  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<Status>("all");
  const [showForm, setShowForm] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [page, setPage] = useState(1);
  const [viewed, setViewed] = useState<{
    id: number;
    focus?: number;
    tab?: ContractTab;
  } | null>(null);
  const [picked, setPicked] = useState<Agenda | null>(null);
  const can = useAgriCan();
  const query = useDebounce(search.trim(), 300);

  const locationsQ = useQuery({
    queryKey: ["agri-locations"],
    queryFn: () => agriService.getLocations(),
    enabled: mode !== "contracts",
  });

  const contractsQ = useQuery({
    queryKey: ["agri-contracts", query, status, page],
    queryFn: () =>
      agriService.getContracts({
        view: "list",
        per_page: PER_PAGE,
        page,
        ...(query ? { search: query } : {}),
        ...(status !== "all" ? { status } : {}),
      }),
    enabled: mode === "contracts",
    placeholderData: keepPreviousData,
  });

  const summaryQ = useQuery({
    queryKey: ["agri-summary"],
    queryFn: () => agriService.getSummary(),
    enabled: mode === "overview",
  });

  const locations: any[] = locationsQ.data ?? [];
  const contracts: any[] = contractsQ.data?.data ?? [];
  const pagination = contractsQ.data?.pagination;
  const summary = summaryQ.data;

  // نفتح على الأهم: المتأخر لو موجود، وبعده القريب
  const tab: Agenda = picked ?? (summary?.overdue.count ? "overdue" : "soon");
  const agenda: AgriAgendaRow[] = summary?.[tab].items ?? [];

  const sum = (key: string) =>
    locations.reduce((s, l) => s + num(l[key]), 0);

  const agendaTabs: { key: Agenda; label: string; icon: React.ElementType; on: string; text: string }[] = [
    { key: "overdue", label: "أقساط متأخرة", icon: AlertTriangle, on: "border-red-200 bg-red-50 ring-1 ring-red-100", text: "text-red-600" },
    { key: "soon", label: "خلال 30 يوم", icon: CalendarDays, on: "border-blue-200 bg-blue-50 ring-1 ring-blue-100", text: "text-blue-700" },
    { key: "refunds_due", label: "استرجاع للعملاء", icon: Undo2, on: "border-[#E9C9BF] bg-[#FBF1EE] ring-1 ring-[#F3DDD5]", text: "text-[#9A3B26]" },
  ];
  const agendaTone = agendaTabs.find((t) => t.key === tab)!;

  return (
    <MainLayout>
      <div
        dir="rtl"
        className="min-h-full bg-[#F6F8F6] pb-10"
      >
        <div className="mx-auto max-w-[1500px] space-y-6 px-3 py-5 sm:px-5 lg:px-8 lg:py-7">

          {/* Page Header */}
          <header className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="grid h-12 w-12 place-items-center rounded-2xl bg-[#174C3C] text-[#E5B64D] shadow-sm">
                <Sprout className="h-6 w-6" />
              </div>

              <div>
                <p className="mb-1 text-[11px] font-bold tracking-wider text-[#548064]">
                  AGRICULTURAL MANAGEMENT
                </p>
                <h1 className="text-xl font-black text-slate-900 sm:text-2xl">
                  {TITLES[mode]}
                </h1>
              </div>
            </div>

            <div className="flex w-full flex-wrap gap-2 sm:w-auto">
              {mode === "locations" && (
                <Button
                  variant="outline"
                  className="h-11 flex-1 rounded-xl border-slate-200 bg-white sm:flex-none"
                  onClick={() => setShowSettings(true)}
                >
                  <Settings2 className="me-2 h-4 w-4" />
                  إدارة المواقع
                </Button>
              )}

              {mode !== "locations" && can("create") && (
                <Button
                  className={`h-11 flex-1 rounded-xl px-5 sm:flex-none ${primaryButton}`}
                  onClick={() => setShowForm(true)}
                >
                  <Plus className="me-2 h-4 w-4" />
                  إنشاء عقد جديد
                </Button>
              )}
            </div>
          </header>

          {/* Errors */}
          {(locationsQ.isError ||
            contractsQ.isError ||
            summaryQ.isError) && (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 p-4"
              >
                <span className="flex items-center gap-2 text-sm font-bold text-red-700">
                  <AlertTriangle className="h-5 w-5" />
                  حصل خطأ أثناء تحميل بعض البيانات.
                </span>

                <Button
                  size="sm"
                  variant="outline"
                  className="rounded-lg border-red-200 bg-white"
                  onClick={() => {
                    [locationsQ, contractsQ, summaryQ]
                      .filter((q) => q.isError)
                      .forEach((q) => q.refetch());
                  }}
                >
                  إعادة المحاولة
                </Button>
              </div>
            )}

          {/* Overview */}
          {mode === "overview" && (
            <>
              {/* Welcome Banner */}
              <section className="relative overflow-hidden rounded-3xl bg-[#174C3C] p-5 text-white shadow-md sm:p-7">
                <div className="pointer-events-none absolute -left-12 -top-20 h-64 w-64 rounded-full border-[35px] border-white/[0.04]" />
                <div className="pointer-events-none absolute -bottom-24 right-1/3 h-64 w-64 rounded-full border-[35px] border-white/[0.04]" />

                <div className="relative z-10 flex flex-wrap items-center justify-between gap-5">
                  <div className="max-w-xl">
                    <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-semibold text-emerald-100">
                      <Leaf className="h-3.5 w-3.5" />
                      لوحة إدارة الاستثمار الزراعي
                    </div>

                    <h2 className="text-2xl font-black leading-relaxed !text-white sm:text-3xl">
                      إدارة أراضيك وعقودك
                      <br />
                      <span className="text-[#E5B64D]">
                        في مكان واحد.
                      </span>
                    </h2>

                    <p className="mt-3 max-w-md text-sm leading-7 text-emerald-100/80">
                      تابع الأراضي المتاحة، وإشغال القطع، وتحصيلات
                      العقود ومواعيد الأقساط من لوحة تحكم واحدة.
                    </p>
                  </div>

                  <div className="flex w-full flex-wrap gap-3 sm:w-auto">
                    <button
                      type="button"
                      onClick={() =>
                        navigate("/agri-investment/contracts")
                      }
                      className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-white px-4 py-3 text-sm font-bold text-[#174C3C] transition hover:bg-emerald-50 sm:flex-none"
                    >
                      <FileText className="h-4 w-4" />
                      عرض العقود
                      <ArrowUpLeft className="h-4 w-4" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowForm(true)}
                      className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-3 text-sm font-bold text-white transition hover:bg-white/20 sm:flex-none"
                    >
                      <Plus className="h-4 w-4" />
                      عقد جديد
                    </button>
                  </div>
                </div>
              </section>

              {/* Statistics */}
              <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <MetricCard
                  title="إجمالي الأراضي"
                  value={money(sum("total_feddan"))}
                  description="إجمالي المساحات بالفدان"
                  icon={MapPin}
                  tone="green"
                  loading={locationsQ.isLoading}
                />

                <MetricCard
                  title="المساحة المتاحة"
                  value={money(sum("available_feddan"))}
                  description="مساحة متاحة للحجز"
                  icon={TrendingUp}
                  tone="blue"
                  loading={locationsQ.isLoading}
                />

                <MetricCard
                  title="العقود النشطة"
                  value={String(summary?.active_contracts ?? 0)}
                  description="العقود الجاري تنفيذها"
                  icon={FileText}
                  tone="purple"
                  loading={summaryQ.isLoading}
                />

                <MetricCard
                  title="مبالغ مستحقة"
                  value={money(summary?.outstanding.amount)}
                  description="إجمالي الأقساط المتبقية"
                  icon={CircleDollarSign}
                  tone="orange"
                  loading={summaryQ.isLoading}
                />
              </section>

              {/* Collection Agenda */}
              <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
                <div className="border-b border-slate-100 p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="grid h-11 w-11 place-items-center rounded-xl bg-orange-50 text-orange-600">
                        <Wallet className="h-5 w-5" />
                      </div>

                      <div>
                        <h2 className="font-extrabold text-slate-800">
                          متابعة التحصيل
                        </h2>
                        <p className="mt-1 text-xs text-slate-400">
                          الأقساط التي تحتاج إلى متابعة
                        </p>
                      </div>
                    </div>

                    <span className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-bold tabular-nums text-slate-600">
                      {summary?.outstanding.count ?? 0} قسط متبقٍ
                    </span>
                  </div>

                  <div className="mt-5 grid gap-3 sm:grid-cols-3">
                    {agendaTabs.map(({ key, label, icon: Icon, on, text }) => (
                      <button
                        key={key}
                        type="button"
                        aria-pressed={tab === key}
                        onClick={() => setPicked(key)}
                        className={`rounded-2xl border p-4 text-start transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5B64D] ${tab === key ? on : "border-slate-200 bg-white hover:bg-slate-50"}`}
                      >
                        <span className="flex items-center justify-between gap-2 text-xs font-bold text-slate-600 sm:text-sm">
                          {label}
                          <Icon className={`h-4 w-4 ${text}`} />
                        </span>
                        <span className={`mt-2 block text-2xl font-black tabular-nums ${text}`}>
                          {money(summary?.[key].amount)}
                        </span>
                        <span className="mt-1 block text-xs text-slate-500">
                          {summary?.[key].count ?? 0} قسط
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="p-3 sm:p-5">
                  {summaryQ.isLoading ? (
                    <Skeleton />
                  ) : agenda.length === 0 ? (
                    <div className="rounded-2xl bg-[#F5F8F5] px-4 py-10 text-center">
                      <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-full bg-[#E6F1E8] text-[#2F7D4F]">
                        <CheckCircle2 className="h-6 w-6" />
                      </div>
                      <p className="font-bold text-slate-700">
                        {tab === "refunds_due" ? "مفيش مبالغ مستحقة للعملاء" : "مفيش أقساط تحتاج متابعة هنا"}
                      </p>
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {agenda.map((row) => {
                        const days = daysFromToday(row.due_date);
                        return (
                          <button
                            key={row.id}
                            type="button"
                            onClick={() =>
                              setViewed(tab === "refunds_due"
                                ? { id: row.contract_id, tab: "refund" }
                                : { id: row.contract_id, focus: row.id })
                            }
                            className="flex w-full flex-wrap items-center gap-3 rounded-xl px-3 py-4 text-start transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5B64D]"
                          >
                            <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-slate-100 ${agendaTone.text}`}>
                              <Clock3 className="h-5 w-5" />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-extrabold text-slate-800">
                                {row.customer_name || "عميل غير محدد"}
                              </span>
                              <span className="mt-1 block text-xs text-slate-500">
                                <bdi dir="ltr">{row.contract_number}</bdi>
                                {" · "}
                                {row.due_date}
                              </span>
                            </span>
                            <span className="text-end">
                              <span className="block font-black tabular-nums text-slate-800">{money(row.remaining)}</span>
                              <span className={`mt-1 block text-[11px] font-bold ${days < 0 ? "text-red-600" : "text-slate-500"}`}>{when(days)}</span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {summary && summary[tab].count > agenda.length && (
                    <p className="mt-3 text-center text-xs text-slate-500">
                      أقرب {agenda.length} من {summary[tab].count}. الباقي في التقارير.
                    </p>
                  )}
                </div>
              </section>

              {/* Quick Navigation */}
              <section className="space-y-4">
                <SectionTitle
                  title="الوصول السريع"
                  description="انتقل مباشرة إلى القسم الذي تريد إدارته."
                  icon={TrendingUp}
                />

                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {[
                    {
                      title: "الأراضي والمواقع",
                      desc: "إدارة المساحات والقطع المتاحة والمحجوزة",
                      path: "/agri-investment/locations",
                      icon: MapPin,
                      color: "text-emerald-700 bg-emerald-50",
                    },
                    {
                      title: "عقود الاستثمار",
                      desc: "متابعة العقود والعملاء والأقساط",
                      path: "/agri-investment/contracts",
                      icon: FileText,
                      color: "text-blue-700 bg-blue-50",
                    },
                    {
                      title: "إدارة المحاصيل",
                      desc: "الوصول إلى المنتجات والمحاصيل",
                      path: "/inventory",
                      icon: Sprout,
                      color: "text-amber-700 bg-amber-50",
                    },
                  ].map((item) => {
                    const Icon = item.icon;

                    return (
                      <button
                        key={item.path}
                        type="button"
                        onClick={() => navigate(item.path)}
                        className="group flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 text-start shadow-sm transition-colors hover:-translate-y-0.5 hover:border-[#80AA8D] hover:shadow-md"
                      >
                        <div
                          className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl ${item.color}`}
                        >
                          <Icon className="h-6 w-6" />
                        </div>

                        <div className="min-w-0 flex-1">
                          <p className="font-extrabold text-slate-800">
                            {item.title}
                          </p>
                          <p className="mt-1 text-xs leading-5 text-slate-400">
                            {item.desc}
                          </p>
                        </div>

                        <ArrowUpLeft className="h-5 w-5 shrink-0 text-slate-300 transition group-hover:text-[#174C3C]" />
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Lands */}
              <section className="space-y-4">
                <SectionTitle
                  title="الأراضي والمواقع"
                  description="نظرة سريعة على الأراضي وتوزيع القطع."
                  icon={Building2}
                  action={
                    <Button
                      variant="outline"
                      className="h-9 rounded-xl border-slate-200 bg-white text-xs"
                      onClick={() =>
                        navigate("/agri-investment/locations")
                      }
                    >
                      كل المواقع
                      <ArrowUpLeft className="me-1 h-4 w-4" />
                    </Button>
                  }
                />

                {locationsQ.isLoading ? (
                  <Skeleton />
                ) : locations.length === 0 ? (
                  <Empty
                    icon={MapPin}
                    title="لا توجد أراضٍ مسجلة"
                    text="أضف أول موقع لتبدأ في إدارة المساحات والقطع."
                    action={
                      <Button
                        className={primaryButton}
                        onClick={() => setShowSettings(true)}
                      >
                        <Plus className="me-2 h-4 w-4" />
                        إضافة موقع
                      </Button>
                    }
                  />
                ) : (
                  <div className="grid gap-4 xl:grid-cols-2">
                    {locations.map((land) => (
                      <LandCard key={land.id} land={land} />
                    ))}
                  </div>
                )}
              </section>
            </>
          )}

          {/* Locations Page */}
          {mode === "locations" && (
            <>
              <section className="overflow-hidden rounded-3xl bg-[#174C3C] p-5 text-white sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium text-emerald-100">
                      إدارة الأراضي الزراعية
                    </p>

                    <h2 className="mt-2 text-2xl font-black !text-white">
                      الأراضي والمواقع
                    </h2>

                    <p className="mt-2 text-sm text-emerald-100/80">
                      راقب المساحات وتوزيع القطع وحالة الحجز.
                    </p>
                  </div>

                  <div className="grid h-14 w-14 place-items-center rounded-2xl bg-white/10 text-[#E5B64D]">
                    <MapPin className="h-7 w-7" />
                  </div>
                </div>
              </section>

              <section className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <MetricCard
                  title="عدد المواقع"
                  value={String(locations.length)}
                  description="موقع مسجل"
                  icon={Building2}
                  loading={locationsQ.isLoading}
                />

                <MetricCard
                  title="المساحة المحجوزة"
                  value={money(sum("used_feddan"))}
                  description="فدان مستخدم"
                  icon={CheckCircle2}
                  tone="blue"
                  loading={locationsQ.isLoading}
                />

                <MetricCard
                  title="المساحة المتاحة"
                  value={money(sum("available_feddan"))}
                  description="فدان متاح"
                  icon={TrendingUp}
                  tone="orange"
                  loading={locationsQ.isLoading}
                />
              </section>

              {locationsQ.isLoading && <Skeleton />}

              {locationsQ.isSuccess && locations.length === 0 && (
                <Empty
                  icon={MapPin}
                  title="ابدأ بإضافة أول موقع"
                  text="الموقع هو الأرض التي ستقسم إلى قطع مرتبطة بعقود الاستثمار."
                  action={
                    <Button
                      className={primaryButton}
                      onClick={() => setShowSettings(true)}
                    >
                      <Plus className="me-2 h-4 w-4" />
                      إضافة موقع جديد
                    </Button>
                  }
                />
              )}

              {locations.length > 0 && (
                <>
                  <div className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
                    لديك{" "}
                    <b className="text-slate-900">
                      {locations.length} موقع
                    </b>
                    ، بإجمالي{" "}
                    <b className="text-[#246344]">
                      {money(sum("total_feddan"))} فدان
                    </b>
                    ، منها{" "}
                    <b className="text-blue-700">
                      {money(sum("available_feddan"))} فدان متاح.
                    </b>
                  </div>

                  <div className="grid gap-4 xl:grid-cols-2">
                    {locations.map((land) => (
                      <LandCard key={land.id} land={land} />
                    ))}
                  </div>

                  <section className={`${cardClass} space-y-4 p-4 sm:p-5`}>
                    <SectionTitle
                      title="مخزن الأرض"
                      description="القطع اللي رجعت من العملاء ومتاحة للحجز."
                      icon={Warehouse}
                    />
                    <LandStore onOpenContract={(id) => setViewed({ id, tab: "refund" })} />
                  </section>
                </>
              )}
            </>
          )}

          {/* Contracts Page */}
          {mode === "contracts" && (
            <section className="space-y-5">
              <div className="overflow-hidden rounded-3xl bg-[#174C3C] p-5 text-white sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="text-sm text-emerald-100">
                      متابعة وإدارة الاتفاقيات
                    </p>

                    <h2 className="mt-2 text-2xl font-black !text-white">
                      عقود الاستثمار
                    </h2>

                    <p className="mt-2 text-sm text-emerald-100/80">
                      جميع العقود والعملاء والأقساط في مكان واحد.
                    </p>
                  </div>

                  <div className="grid h-14 w-14 place-items-center rounded-2xl bg-white/10 text-[#E5B64D]">
                    <FileText className="h-7 w-7" />
                  </div>
                </div>
              </div>

              {/* Filters */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div>
                    <h3 className="font-extrabold text-slate-800">
                      قائمة العقود
                    </h3>
                    <p className="mt-1 text-xs text-slate-400">
                      ابحث عن العقد أو حدد حالته.
                    </p>
                  </div>

                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                    <div className="w-full sm:w-auto">
                      <Segmented<Status>
                        label="حالة العقد"
                        value={status}
                        onChange={(next) => { setStatus(next); setPage(1); }}
                        options={[
                          { value: "all", label: "الكل" },
                          { value: "active", label: "نشط" },
                          { value: "refunding", label: "استرجاع" },
                          { value: "cancelled", label: "ملغي" },
                        ]}
                      />
                    </div>

                    <div className="relative w-full sm:w-72">
                      <Search className="absolute start-3 top-3.5 h-4 w-4 text-slate-400" />

                      <Input
                        className="h-11 rounded-xl border-slate-200 bg-slate-50 pe-9 ps-9 focus-visible:bg-white"
                        placeholder="رقم العقد أو اسم العميل..."
                        value={search}
                        onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                      />

                      {search && (
                        <button
                          type="button"
                          aria-label="مسح البحث"
                          onClick={() => { setSearch(""); setPage(1); }}
                          className="absolute end-3 top-3.5 text-slate-400 transition hover:text-red-500"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Results */}
              {contractsQ.isLoading && <Skeleton />}

              {contractsQ.isSuccess && contracts.length === 0 && (
                <div className="rounded-2xl border border-slate-200 bg-white p-6">
                  <Empty
                    icon={FileText}
                    title={
                      search || status !== "all"
                        ? "لا توجد نتائج مطابقة"
                        : "لا توجد عقود حتى الآن"
                    }
                    text={
                      search || status !== "all"
                        ? "جرب تغيير كلمة البحث أو حالة العقد."
                        : "ابدأ بإنشاء أول عقد استثمار زراعي."
                    }
                    action={
                      !search && status === "all" && can("create") ? (
                        <Button
                          className={primaryButton}
                          onClick={() => setShowForm(true)}
                        >
                          <Plus className="me-2 h-4 w-4" />
                          إنشاء أول عقد
                        </Button>
                      ) : undefined
                    }
                  />
                </div>
              )}

              {contracts.length > 0 && (
                <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                  <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-4 py-3">
                    <span className="text-sm font-bold text-slate-700">
                      نتائج العقود
                    </span>

                    <span className="rounded-full bg-[#EAF3ED] px-3 py-1 text-xs font-bold text-[#246344]">
                      {pagination?.total ?? contracts.length} عقد
                    </span>
                  </div>

                  <div className="divide-y divide-slate-100">
                    {contracts.map((c) => {
                      const lateCount =
                        c.status === "active" && !c.refund_plan?.closes_contract
                          ? (c.installments ?? []).filter(isLate).length
                          : 0;

                      const cancelled = c.status !== "active";

                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setViewed({ id: c.id, tab: c.refund_plan?.open ? "refund" : "payments" })}
                          className={`group grid w-full gap-4 p-4 text-start transition hover:bg-[#F7FAF7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#E5B64D] md:grid-cols-[minmax(12rem,1fr)_2fr_10rem] md:items-center ${cancelled ? "opacity-60" : ""
                            }`}
                        >
                          {/* Customer */}
                          <div className="flex min-w-0 items-center gap-3">
                            <div
                              className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${cancelled
                                ? "bg-slate-100 text-slate-500"
                                : "bg-[#EAF3ED] text-[#246344]"
                                }`}
                            >
                              <FileText className="h-5 w-5" />
                            </div>

                            <div className="min-w-0">
                              <p className="truncate font-extrabold text-slate-800">
                                {c.customer?.name || "عميل غير محدد"}
                              </p>

                              <p className="mt-1 text-xs text-slate-400">
                                <bdi dir="ltr">
                                  {c.contract_number}
                                </bdi>
                              </p>
                            </div>
                          </div>

                          {/* Installments */}
                          <div className="min-w-0 space-y-2">
                            <SeasonStrip
                              rows={c.installments ?? []}
                            />

                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                              <span className="text-slate-500">
                                تم تحصيل{" "}
                                <b className="text-slate-800">
                                  {money(c.net_paid_amount)}
                                </b>
                                {" "}من{" "}
                                <b className="text-slate-800">
                                  {money(c.grand_total)}
                                </b>
                              </span>

                              {cancelled ? (
                                <span className="rounded-full bg-slate-100 px-2.5 py-1 font-bold text-slate-500">
                                  ملغي
                                </span>
                              ) : c.refund_plan?.open ? (
                                <span className="rounded-full bg-amber-100 px-2.5 py-1 font-bold text-amber-900">
                                  استرجاع، باقي {money(c.refund_plan.remaining)}
                                </span>
                              ) : lateCount > 0 ? (
                                <span className="rounded-full bg-red-50 px-2.5 py-1 font-bold text-red-600">
                                  {lateCount} قسط متأخر
                                </span>
                              ) : (
                                <span className="rounded-full bg-green-50 px-2.5 py-1 font-bold text-green-700">
                                  منتظم
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Remaining */}
                          <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-3 md:block md:border-0 md:pt-0 md:text-end">
                            <div>
                              <p className="text-xs text-slate-400">
                                المبلغ المتبقي
                              </p>

                              <p className="mt-1 text-xl font-black tabular-nums text-slate-900">
                                {money(c.remaining_amount)}
                              </p>
                            </div>

                            <ArrowUpLeft className="h-5 w-5 text-slate-300 transition group-hover:text-[#174C3C]" />
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {pagination && pagination.last_page > 1 && (
                    <nav aria-label="صفحات العقود" className="flex items-center justify-center gap-4 border-t border-slate-100 p-4 text-sm">
                      <Button variant="outline" className="h-10 rounded-xl" disabled={page <= 1 || contractsQ.isFetching} onClick={() => setPage(page - 1)}>السابق</Button>
                      <span className="tabular-nums text-slate-600">{pagination.current_page} من {pagination.last_page}</span>
                      <Button variant="outline" className="h-10 rounded-xl" disabled={page >= pagination.last_page || contractsQ.isFetching} onClick={() => setPage(page + 1)}>التالي</Button>
                    </nav>
                  )}
                </div>
              )}
            </section>
          )}
        </div>
      </div>

      {/* Dialogs */}
      <Suspense fallback={null}>
        {showForm && (
          <ContractFormDialog
            onClose={() => setShowForm(false)}
            onNavigate={navigate}
            onOpenSettings={() => setShowSettings(true)}
            onCreated={(contract) => {
              setShowForm(false);
              setViewed({ id: contract.id });
            }}
          />
        )}

        {viewed && (
          <ContractDetailsDialog
            key={viewed.id}
            contractId={viewed.id}
            focus={viewed.focus}
            initialTab={viewed.tab}
            onClose={() => setViewed(null)}
          />
        )}

        {showSettings && (
          <SettingsDialog onClose={() => setShowSettings(false)} />
        )}
      </Suspense>
    </MainLayout>
  );
}