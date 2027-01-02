import api from "@/lib/api";
import type { CustomerBoard } from "@/components/agri/customerBoard";

export type PaymentFrequency = "monthly" | "quarterly" | "half_yearly" | "yearly";

export interface AgriSettings {
  business_type: string;
  business_types: { value: string; label: string }[];
}

export interface AgriLocation {
  id: number;
  name: string;
  branch_id: number | null;
  branch: string | null;
  total_feddan: number;
  used_feddan: number;
  available_feddan: number;
  notes: string | null;
  active: boolean;
  plots: AgriPlotRef[];
  /** مخزن الأرض: قطع رجعت من العملاء ومتاحة للحجز */
  returned_plots: AgriStoredPlot[];
}

export interface AgriStoredPlot {
  id: number;
  plot_number: string;
  feddan: number;
  value: number;
  refund_amount: number;
  return_date: string | null;
  contract_id: number;
  contract_number: string | null;
  customer_name: string | null;
}

export interface AgriLandReturn {
  id: number;
  plan_no: number;
  location_name: string | null;
  plot_number: string;
  feddan: number;
  value: number;
  refund_amount: number;
  discount: number;
  status: "in_store" | "sold";
  return_date: string | null;
  reason: string | null;
}

export interface AgriPlotRef {
  id: number;
  plot_number: string;
  feddan: number;
  contract_id: number;
  contract_number: string;
  customer_id: number | null;
  customer_name: string | null;
}

export interface AgriServiceItem {
  id: number;
  name: string;
  name_ar: string | null;
  code: string | null;
  active: boolean;
  sort_order: number;
  notes: string | null;
}

export interface AgriCrop {
  id: number;
  product_id: number;
  product_name: string | null;
  feddan: number;
  total_price: number;
  notes: string | null;
}

export interface AgriPlot {
  id: number;
  agri_location_id: number;
  location_name: string | null;
  plot_number: string;
  feddan: number;
  /** رجعت للمخزن والعقد مكمّل من غيرها */
  returned: boolean;
  crops: AgriCrop[];
}

export interface AgriContractServiceLine {
  id: number;
  agri_service_id: number;
  service_name: string | null;
  price: number;
  notes: string | null;
}

export interface AgriInstallmentPayment {
  id: number;
  amount: number;
  paid_at: string | null;
  notes: string | null;
  created_by: number | null;
}

export interface AgriContractRefund {
  id: number;
  amount: number;
  refunded_at: string | null;
  treasury_name: string | null;
  notes: string | null;
  created_by: number | null;
}

export interface AgriInstallment {
  id: number;
  sequence: number;
  due_date: string | null;
  amount: number;
  paid_amount: number;
  remaining: number;
  status: string;
  paid_at: string | null;
  is_extension?: boolean;
  promised_at?: string | null;
  note?: string | null;
  payments?: AgriInstallmentPayment[];
}

export interface AgriContract {
  id: number;
  contract_number: string;
  customer_id: number;
  customer: { id: number; name: string; phone: string | null } | null;
  sales_representative: { id: number; name: string } | null;
  branch: string | null;
  treasury_id: number | null;
  treasury_name: string | null;
  budget: number;
  paid_amount: number;
  initial_payment_amount: number;
  refunded_amount: number;
  net_paid_amount: number;
  crops_total: number;
  services_total: number;
  grand_total: number;
  /** اللي نزل من إجمالي العقد بسبب أرض رجعت */
  returned_total: number;
  land_returns: AgriLandReturn[];
  remaining_amount: number;
  payment_frequency: PaymentFrequency;
  start_date: string | null;
  status: string;
  notes: string | null;
  created_at: string | null;
  plots: AgriPlot[];
  services: AgriContractServiceLine[];
  installments: AgriInstallment[];
  refunds: AgriContractRefund[];
}

export interface AgriTotals { count: number; amount: number }

export interface AgriAgendaRow {
  id: number;
  contract_id: number;
  contract_number: string | null;
  customer_name: string | null;
  due_date: string;
  remaining: number;
}

export type AgriAgenda = AgriTotals & { items: AgriAgendaRow[] };

export interface AgriSummary {
  active_contracts: number;
  refunding_contracts: number;
  outstanding: AgriTotals;
  overdue: AgriAgenda;
  soon: AgriAgenda;
  refunds_due: AgriAgenda;
}

export interface AgriCashRow {
  id: string;
  date: string;
  kind?: "crops" | "services" | "down_crops" | "down_services";
  contract_id: number;
  contract_number: string | null;
  customer_name: string | null;
  method: string | null;
  receipt_number: string | null;
  treasury_name: string | null;
  created_by_name: string | null;
  amount: number;
}

export interface AgriReport {
  from: string;
  to: string;
  totals: {
    contracts: number; contract_value: number; crops_value: number; services_value: number;
    collected: number; refunded: number; net: number;
    outstanding: AgriTotals; overdue: AgriTotals; refunds_due: AgriTotals;
  };
  monthly: { month: string; contracts: number; collected: number; refunded: number }[];
  aging: ({ key: string } & AgriTotals)[];
  by_method: { method: string; count: number; amount: number }[];
  collections: AgriCashRow[];
  refunds: AgriCashRow[];
  truncated: boolean;
  receivables: { customer_name: string | null; phone: string | null; contracts: number; total: number; paid: number; remaining: number; overdue: number }[];
  crops: { name: string; feddan: number; value: number }[];
  representatives: { name: string; contracts: number; value: number; collected: number }[];
}

/** collect = على العملاء، refund = استرجاع للعملاء */
export type InstallmentSide = "collect" | "refund";
export type InstallmentStatus = "overdue" | "upcoming" | "paid" | "all";
export type InstallmentAging = "d30" | "d60" | "d90" | "older";

export interface AgriInstallmentFilters {
  side: InstallmentSide;
  status: InstallmentStatus;
  /** من/إلى (YYYY-MM-DD): تاريخ الاستحقاق، ومع paid تاريخ التحصيل أو الصرف الفعلي */
  from?: string;
  to?: string;
  aging?: InstallmentAging;
  /** طريقة الدفع، مع paid بس */
  method?: string;
  type?: "crops" | "services";
  location_id?: number;
  search?: string;
  sort?: "date" | "amount";
  page?: number;
  per_page?: number;
}

/** سند فعلي: إيصال تحصيل أو سند صرف */
export interface AgriVoucher {
  id: number;
  date: string | null;
  time: string | null;
  amount: number;
  method: string;
  receipt_number: string | null;
  reference: string | null;
  bank_name: string | null;
  cheque_number: string | null;
  cheque_date: string | null;
  treasury: string | null;
  cashier: string | null;
  notes: string | null;
}

export interface AgriInstallmentRow {
  /** رقم القسط، أو رقم السند مع paid */
  id: number;
  installment_id: number | null;
  contract_id: number;
  contract_number: string | null;
  customer_name: string | null;
  phone: string | null;
  representative: string | null;
  land: string | null;
  /** collect: محاصيل أو خدمات. refund: الأرض كلها، أو قطع منها، أو رد مبلغ من غير أرض */
  type: "crops" | "services" | "all" | "plots" | "money";
  /** سبب الارتجاع */
  reason: string | null;
  /** رقم القسط جوه خطته، وعدد أقساطها */
  number: number | null;
  of: number | null;
  due_date: string | null;
  promised_at: string | null;
  paid_at: string | null;
  amount: number;
  paid_amount: number;
  remaining: number;
  status: "overdue" | "upcoming" | "paid";
  /** سالب = متأخر، صفر = النهارده، موجب = باقي له */
  days: number;
  vouchers: AgriVoucher[];
}

export interface AgriInstallmentTotals { count: number; amount: number; paid: number; remaining: number }

export interface AgriInstallmentsReport {
  sides: Record<InstallmentSide, { overdue: AgriInstallmentTotals; upcoming: AgriInstallmentTotals }>;
  tabs: Record<InstallmentStatus, AgriInstallmentTotals>;
  aging: { key: InstallmentAging; count: number; remaining: number }[];
  methods: { key: string; count: number; amount: number }[];
  totals: AgriInstallmentTotals;
  rows: AgriInstallmentRow[];
  pagination: { current_page: number; last_page: number; total: number; per_page: number };
}

export const FREQUENCY_LABELS: Record<PaymentFrequency, { ar: string; en: string; periods: number }> = {
  monthly: { ar: "شهري", en: "Monthly", periods: 12 },
  quarterly: { ar: "ربع سنوي", en: "Quarterly", periods: 4 },
  half_yearly: { ar: "نصف سنوي", en: "Half-yearly", periods: 2 },
  yearly: { ar: "سنوي", en: "Yearly", periods: 1 },
};

export const agriService = {
  async getSettings(): Promise<AgriSettings> {
    const r = await api.get("/agri/settings");
    return r.data;
  },
  async updateSettings(businessType: string): Promise<AgriSettings> {
    const r = await api.put("/agri/settings", { business_type: businessType });
    return r.data;
  },
  async getLocations(): Promise<AgriLocation[]> {
    const r = await api.get("/agri/locations");
    return r.data.data ?? [];
  },
  async createLocation(payload: Partial<AgriLocation>) {
    const r = await api.post("/agri/locations", payload);
    return r.data.data;
  },
  async updateLocation(id: number, payload: Partial<AgriLocation>) {
    const r = await api.put(`/agri/locations/${id}`, payload);
    return r.data.data;
  },
  async deleteLocation(id: number) {
    const r = await api.delete(`/agri/locations/${id}`);
    return r.data;
  },
  async getServices(): Promise<AgriServiceItem[]> {
    const r = await api.get("/agri/services");
    return r.data.data ?? [];
  },
  async createService(payload: Partial<AgriServiceItem>) {
    const r = await api.post("/agri/services", payload);
    return r.data.data;
  },
  async updateService(id: number, payload: Partial<AgriServiceItem>) {
    const r = await api.put(`/agri/services/${id}`, payload);
    return r.data.data;
  },
  async deleteService(id: number) {
    const r = await api.delete(`/agri/services/${id}`);
    return r.data;
  },
  async getContracts(params?: Record<string, string | number>): Promise<{ data: AgriContract[]; pagination: any }> {
    const r = await api.get("/agri/contracts", { params });
    return r.data;
  },
  async createContract(payload: any): Promise<AgriContract> {
    const r = await api.post("/agri/contracts", payload);
    return r.data.data;
  },
  async getContract(id: number): Promise<AgriContract> {
    const r = await api.get(`/agri/contracts/${id}`);
    return r.data.data;
  },
  async cancelContract(id: number): Promise<AgriContract> {
    const r = await api.post(`/agri/contracts/${id}/cancel`);
    return r.data.data;
  },
  async refundContract(id: number, amount: number, notes?: string | null): Promise<AgriContract> {
    const r = await api.post(`/agri/contracts/${id}/refund`, {
      amount,
      ...(notes ? { notes } : {}),
    });
    return r.data.data;
  },
  async createRefundPlan(id: number, payload: {
    amount: number; closes_contract: boolean; reason: string | null; schedule: { due_date: string; amount: number }[];
    plots?: { id: number; refund_amount: number; crops: { id: number; feddan: number }[] }[];
  }): Promise<AgriContract> {
    const r = await api.post(`/agri/contracts/${id}/refund-plan`, payload);
    return r.data.data;
  },
  async payRefundInstallment(id: number, payload: Record<string, unknown>): Promise<AgriContract> {
    const r = await api.post(`/agri/contracts/${id}/refund-plan/pay`, payload);
    return r.data.data;
  },
  async cancelRefundPlan(id: number): Promise<AgriContract> {
    const r = await api.post(`/agri/contracts/${id}/refund-plan/cancel`);
    return r.data.data;
  },
  async getSummary(): Promise<AgriSummary> {
    const r = await api.get("/agri/summary");
    return r.data.data;
  },
  async getReport(params: Record<string, string | number>): Promise<AgriReport> {
    const r = await api.get("/agri/reports", { params });
    return r.data.data;
  },
  async getInstallmentsReport(params: AgriInstallmentFilters): Promise<AgriInstallmentsReport> {
    const r = await api.get("/agri/installments", { params });
    return r.data.data;
  },
  /** مين عليه إيه في الشهر (YYYY-MM) */
  async getCustomerBoard(month: string): Promise<CustomerBoard> {
    const r = await api.get("/agri/customers", { params: { month } });
    return r.data.data;
  },
  async payInstallment(
    contractId: number,
    installmentId: number,
    amount: number,
    promisedAt?: string | null,
    notes?: string | null,
  ): Promise<AgriContract> {
    const r = await api.post(`/agri/contracts/${contractId}/installments/pay`, {
      installment_id: installmentId,
      amount,
      ...(promisedAt ? { promised_at: promisedAt } : {}),
      ...(notes ? { notes } : {}),
    });
    return r.data.data;
  },
};

export function apiErrorMessage(error: any, fallback: string): string {
  const data = error?.response?.data;
  if (data?.message) return data.message;
  if (data?.errors) {
    const first = Object.values(data.errors)[0] as string[] | undefined;
    if (first?.[0]) return first[0];
  }
  return fallback;
}