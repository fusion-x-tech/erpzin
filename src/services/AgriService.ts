import api from "@/lib/api";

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
