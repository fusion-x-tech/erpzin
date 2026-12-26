/* eslint-disable @typescript-eslint/no-explicit-any */
import React, { useState, useRef, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLanguage } from '@/contexts/LanguageContext';
import { useRegionalSettings } from '@/contexts/RegionalSettingsContext';
import { useAuth } from '@/contexts/AuthContext';
import { agriService, FREQUENCY_LABELS } from '@/services/AgriService';
import MainLayout from '@/components/layout/MainLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { Progress } from '@/components/ui/progress';
import { useQuery } from '@tanstack/react-query';
import api from '@/lib/api';
import { 
  BarChart, Bar, PieChart, Pie, Cell, AreaChart, Area,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  RadialBarChart, RadialBar
} from 'recharts';
import { 
  Download, 
  Printer, 
  FileSpreadsheet, 
  TrendingUp,
  TrendingDown,
  Package,
  DollarSign,
  Users,
  Calendar,
  Wallet,
  Building2,
  ArrowUpRight,
  ArrowDownRight,
  BarChart3,
  PieChart as PieChartIcon,
  Activity,
  ShoppingCart,
  CreditCard,
  Landmark,
  ClipboardList,
  Target,
  Zap,
  AlertTriangle,
  Filter,
  LayoutGrid,
  List,
  Receipt,
  Truck,
  Minus,
  Info,
  FileText,
  Sprout
} from 'lucide-react';
import { format, subDays, subMonths, subQuarters, subYears, startOfDay, endOfDay } from 'date-fns';
import { ar } from 'date-fns/locale';
import { toast } from 'sonner';
import * as XLSX from 'xlsx';
import ReadyReports from '@/components/reports/ReadyReports';
import ProfitLossReport from '@/components/reports/ProfitLossReport';
import SalesAnalysisReport from '@/components/reports/SalesAnalysisReport';
import CustomerSupplierMovement from '@/components/reports/CustomerSupplierMovement';
import BackendReportsPanel from '@/components/reports/BackendReportsPanel';
import DailyReportsDashboard from '@/components/reports/DailyReportsDashboard';
import { Tooltip as UITooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';

// ==================== Types ====================
interface Branch {
  id: number;
  name: string;
  code: string;
  phone: string;
  address: string;
  manager: string;
  active: boolean;
  main_branch: boolean;
  image: string;
  created_at: string;
  updated_at: string;
}

interface BranchResponse {
  data: Branch[];
  links: any;
  meta: any;
  result: string;
  message: string;
  status: number;
}

interface SalesInvoice {
  id: number;
  invoice_number: string;
  customer: {
    id: number;
    name: string;
  };
  sales_representative: {
    id: number | null;
    name: string | null;
  };
  branch: string;
  warehouse: string;
  currency: string | null;
  tax: string | null;
  payment_method: string;
  due_date: string | null;
  note: string | null;
  total_amount: string;
  items: any[];
  created_at: string;
}

interface SalesInvoiceResponse {
  data: SalesInvoice[];
  links: any;
  meta: any;
  result: string;
  message: string;
  status: number;
}

interface POSInvoice {
  id: number;
  invoice_number: string;
  customer: {
    id: number;
    name: string;
  };
  status: string;
  amounts: {
    total: string;
    paid: string;
    remaining: string;
  };
  items: Array<{
    product_id: number;
    product_name: string;
    quantity: number;
    price: string;
    total: string;
  }>;
  payments: Array<{
    method: string;
    amount: string;
  }>;
  created_at: string;
}

interface POSInvoiceResponse {
  data: POSInvoice[];
  links: any;
  meta: any;
  result: string;
  message: string;
  status: number;
}

interface PurchaseInvoice {
  id: number;
  invoice_number: string;
  supplier: {
    id: number | null;
    name: string | null;
  };
  branch: string;
  warehouse: string;
  currency: string | null;
  tax: string | null;
  invoice_date: string;
  due_date: string | null;
  payment_method: string;
  note: string | null;
  subtotal: string;
  discount_total: string;
  tax_total: string;
  total_amount: string;
  items: any[];
  created_at: string;
}

interface PurchaseInvoiceResponse {
  data: PurchaseInvoice[];
  links: any;
  meta: any;
  result: string;
  message: string;
  status: number;
}

interface Customer {
  id: number;
  name: string;
  address: string;
  email: string | null;
  phone: string;
  point: number | null;
  last_paid_amount: number | null;
  created_at: string;
}

interface CustomerResponse {
  data: Customer[];
  links: any;
  meta: any;
  result: string;
  message: string;
  status: number;
}

interface Product {
  id: number;
  name: string;
  description: string;
  sku: string;
  barcode: string;
  stock: number;
  reorder_level: number;
  price: string;
  cost: string;
  active: boolean;
  category: {
    id: number;
    name: string;
  } | null;
  units: any[];
  created_at: string;
  updated_at: string;
}

interface ProductResponse {
  data: Product[];
  links: any;
  meta: any;
  result: string;
  message: string;
  status: number;
}

interface Expense {
  id: number;
  category: string;
  amount: string;
  description: string;
  date: string;
  payment_method: string;
  payment_method_arabic: string;
}

interface ExpenseResponse {
  data: Expense[];
  links: any;
  meta: any;
  result: string;
  message: string;
  status: number;
}

interface Revenue {
  id: number;
  category: string;
  amount: string;
  description: string;
  date: string;
  payment_method: string;
  payment_method_arabic: string;
}

interface RevenueResponse {
  data: Revenue[];
  links: any;
  meta: any;
  result: string;
  message: string;
  status: number;
}

interface Treasury {
  id: number;
  name: string;
  code: string;
  branch_id: number;
  branch: Branch;
  balance: number;
  currency: string;
  is_main: boolean;
  notes: string;
  created_at: string;
}

interface TreasuryResponse {
  data: Treasury[];
  links: any;
  meta: any;
  result: string;
  message: string;
  status: number;
}

interface Bank {
  id: number;
  name: string;
  code: string;
  branch_id: number;
  branch: Branch;
  balance: number;
  currency: string;
  is_main: boolean;
  notes: string;
  created_at: string;
}

interface BankResponse {
  data: Bank[];
  links: any;
  meta: any;
  result: string;
  message: string;
  status: number;
}

interface Shift {
  id: number;
  shift_number: string;
  branch_id: number;
  user_id: number;
  opened_at: string;
  closed_at: string | null;
  opening_amount: number;
  closing_amount: number | null;
  total_sales: number;
  status: string;
}

interface ShiftResponse {
  data: Shift[];
  links: any;
  meta: any;
  result: string;
  message: string;
  status: number;
}

interface ChartDataPoint {
  date: string;
  sales: number;
  orders: number;
}

interface CategoryStock {
  name: string;
  stock: number;
  value: number;
  percentage: number;
}

interface ExpenseCategory {
  name: string;
  value: number;
  count: number;
  percentage: number;
}

const safeReportDate = (value: unknown, pattern: string): string => {
  if (typeof value !== 'string' || !value.trim()) return '-';
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? '-' : format(parsed, pattern);
};

const Reports = () => {
  const { language, direction } = useLanguage();
  const { formatCurrency: formatRegionalCurrency } = useRegionalSettings();
  const { user } = useAuth();
  const isAgri = user?.business_type === 'agri_investment';
  const printRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('daily');
  const [dateRange, setDateRange] = useState('month');
  const [startDate, setStartDate] = useState(format(subMonths(new Date(), 1), 'yyyy-MM-dd'));
  const [endDate, setEndDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [selectedBranch, setSelectedBranch] = useState('all');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const agriContractsQ = useQuery({
    queryKey: ['agri-report-contracts'],
    queryFn: () => agriService.getContracts({ per_page: 500 }),
    enabled: isAgri,
  });
  const agriLocationsQ = useQuery({
    queryKey: ['agri-report-locations'],
    queryFn: () => agriService.getLocations(),
    enabled: isAgri,
  });

  // ==================== Date Range Helper ====================
  const getDateRange = useMemo(() => {
    const now = new Date();
    switch (dateRange) {
      case 'today': 
        return { 
          start: startOfDay(now), 
          end: endOfDay(now) 
        };
      case 'week': 
        return { 
          start: subDays(now, 7), 
          end: now 
        };
      case 'month': 
        return { 
          start: subMonths(now, 1), 
          end: now 
        };
      case 'quarter': 
        return { 
          start: subQuarters(now, 1), 
          end: now 
        };
      case 'year': 
        return { 
          start: subYears(now, 1), 
          end: now 
        };
      case 'custom': 
        return { 
          start: new Date(startDate), 
          end: new Date(endDate) 
        };
      default: 
        return { 
          start: subMonths(now, 1), 
          end: now 
        };
    }
  }, [dateRange, startDate, endDate]);

  const range = getDateRange;

  // ==================== Format Dates for API ====================
  const dateFrom = format(range.start, 'yyyy-MM-dd');
  const dateTo = format(range.end, 'yyyy-MM-dd');
  const dateTimeFrom = `${dateFrom} 00:00:00`;
  const dateTimeTo = `${dateTo} 23:59:59`;

  // ==================== Fetch Branches ====================
  const { data: branches = [], isLoading: loadingBranches } = useQuery<Branch[]>({
    queryKey: ['branches'],
    queryFn: async () => {
      try {
        const response = await api.post<BranchResponse>('/branch/index');
        return response.data.data || [];
      } catch (error) {
        console.error('Error fetching branches:', error);
        return [];
      }
    }
  });

  // ==================== Fetch Sales Invoices ====================
  const { data: salesInvoices = [], isLoading: loadingSales } = useQuery<SalesInvoice[]>({
    queryKey: ['sales-invoices', dateFrom, dateTo, selectedBranch],
    queryFn: async () => {
      try {
        const params: any = {
          date_from: dateTimeFrom,
          date_to: dateTimeTo,
          paginate: false,
          perPage: 300
        };
        
        if (selectedBranch !== 'all') {
          params.branch_id = selectedBranch;
        }

        const response = await api.post<SalesInvoiceResponse>('/sales-invoices/index', params);
        return response.data.data || [];
      } catch (error) {
        console.error('Error fetching sales invoices:', error);
        toast.error(language === 'ar' ? 'حدث خطأ في جلب بيانات المبيعات' : 'Error fetching sales data');
        return [];
      }
    }
  });

  // ==================== Fetch POS Invoices ====================
  const { data: posInvoices = [] } = useQuery<POSInvoice[]>({
    queryKey: ['pos-invoices', dateFrom, dateTo, selectedBranch],
    queryFn: async () => {
      try {
        const params: any = {
          orderBy: 'id',
          orderByDirection: 'desc',
          perPage: 300,
          paginate: false
        };
        
        params.date_from = `${dateFrom} 00:00:00`;
        params.date_to = `${dateTo} 23:59:59`;
        
        if (selectedBranch !== 'all') {
          params.branch_id = selectedBranch;
        }

        const response = await api.post<POSInvoiceResponse>('/invoices/index', params);
        return response.data.data || [];
      } catch (error) {
        console.error('Error fetching POS invoices:', error);
        return [];
      }
    }
  });

  // ==================== Fetch Purchase Invoices ====================
  const { data: purchaseInvoices = [] } = useQuery<PurchaseInvoice[]>({
    queryKey: ['purchase-invoices', dateFrom, dateTo],
    queryFn: async () => {
      try {
        const response = await api.post<PurchaseInvoiceResponse>('/purchases-invoices/index', {
          date_from: dateTimeFrom,
          date_to: dateTimeTo,
          paginate: false
        });
        return response.data.data || [];
      } catch (error) {
        console.error('Error fetching purchase invoices:', error);
        return [];
      }
    }
  });

  // ==================== Fetch Customers ====================
  const { data: customers = [] } = useQuery<Customer[]>({
    queryKey: ['customers'],
    queryFn: async () => {
      try {
        const response = await api.post<CustomerResponse>('/customer/index');
        return response.data.data || [];
      } catch (error) {
        console.error('Error fetching customers:', error);
        return [];
      }
    }
  });

  // ==================== Fetch Products ====================
  const { data: products = [] } = useQuery<Product[]>({
    queryKey: ['products'],
    queryFn: async () => {
      try {
        const response = await api.post<ProductResponse>('/product/index',{
          perPage: 2000,
        });
        return response.data.data || [];
      } catch (error) {
        console.error('Error fetching products:', error);
        return [];
      }
    }
  });

  // ==================== Fetch Expenses ====================
  const { data: expenses = [] } = useQuery<Expense[]>({
    queryKey: ['expenses', dateFrom, dateTo],
    queryFn: async () => {
      try {
        const response = await api.post<ExpenseResponse>('/finance/index', {
          date_from: dateFrom,
          date_to: dateTo
        });
        return response.data.data || [];
      } catch (error) {
        console.error('Error fetching expenses:', error);
        return [];
      }
    }
  });

  // ==================== Fetch Revenues ====================
  const { data: revenues = [] } = useQuery<Revenue[]>({
    queryKey: ['revenues', dateFrom, dateTo],
    queryFn: async () => {
      try {
        const response = await api.post<RevenueResponse>('/revenue/index', {
          date_from: dateFrom,
          date_to: dateTo
        });
        return response.data.data || [];
      } catch (error) {
        console.error('Error fetching revenues:', error);
        return [];
      }
    }
  });

  // ==================== Fetch Treasuries ====================
  const { data: treasuries = [] } = useQuery<Treasury[]>({
    queryKey: ['treasuries'],
    queryFn: async () => {
      try {
        const response = await api.post<TreasuryResponse>('/treasury/index');
        return response.data.data || [];
      } catch (error) {
        console.error('Error fetching treasuries:', error);
        return [];
      }
    }
  });

  // ==================== Fetch Banks ====================
  const { data: banks = [] } = useQuery<Bank[]>({
    queryKey: ['banks'],
    queryFn: async () => {
      try {
        const response = await api.post<BankResponse>('/bank/index');
        return response.data.data || [];
      } catch (error) {
        console.error('Error fetching banks:', error);
        return [];
      }
    }
  });

  // ==================== Fetch Shifts ====================
  const { data: shifts = [] } = useQuery<Shift[]>({
    queryKey: ['shifts', dateFrom, dateTo],
    queryFn: async () => {
      try {
        const response = await api.get<ShiftResponse>('/shifts', {});
        return response.data.data || [];
      } catch (error) {
        console.error('Error fetching shifts:', error);
        return [];
      }
    }
  });

  // ==================== دمج مبيعات الفواتير العادية و POS ====================
  const allSalesInvoices = useMemo(() => {
    return [...salesInvoices, ...posInvoices];
  }, [salesInvoices, posInvoices]);

  // ==================== Calculate Stats with useMemo ====================
  const stats = useMemo(() => {
    const totalRegularSales = salesInvoices.reduce((sum, inv) => sum + Number(inv.total_amount), 0);
    const totalRegularOrders = salesInvoices.length;
    const totalPOSSales = posInvoices.reduce((sum, inv) => {
      const amount = inv.amounts?.total ? Number(inv.amounts.total) : 0;
      return sum + amount;
    }, 0);
    const totalPOSOrders = posInvoices.length;
    
    const totalSales = totalRegularSales + totalPOSSales;
    const totalOrders = totalRegularOrders + totalPOSOrders;
    const avgOrderValue = totalOrders > 0 ? totalSales / totalOrders : 0;

    const totalPurchases = purchaseInvoices.reduce((sum, inv) => sum + Number(inv.total_amount), 0);
    const totalExpenses = expenses.reduce((sum, exp) => sum + Number(exp.amount), 0);
    const totalRevenues = revenues.reduce((sum, rev) => sum + Number(rev.amount), 0);

    const totalRevenue = totalSales + totalRevenues;
    const netProfit = totalRevenue - totalExpenses - totalPurchases;
    const profitMargin = totalRevenue > 0 ? (netProfit / totalRevenue) * 100 : 0;
    const expenseRatio = totalRevenue > 0 ? (totalExpenses / totalRevenue) * 100 : 0;
    const grossProfit = totalSales - totalPurchases;
    const grossProfitMargin = totalSales > 0 ? (grossProfit / totalSales) * 100 : 0;

    const totalTreasuryBalance = treasuries.reduce((sum, t) => sum + Number(t.balance || 0), 0);
    const totalBankBalance = banks.reduce((sum, b) => sum + Number(b.balance || 0), 0);
    const totalLiquidity = totalTreasuryBalance + totalBankBalance;

    const totalProducts = products.length;
    const totalStock = products.reduce((sum, p) => sum + p.stock, 0);
    const stockValue = products.reduce((sum, p) => sum + (p.stock * Number(p.cost || 0)), 0);
    
    const lowStockProducts = products.filter(p => p.stock > 0 && p.stock <= (p.reorder_level || 5));
    const outOfStockProducts = products.filter(p => p.stock === 0);

    const newCustomers = customers.filter(c => {
      const created = new Date(c.created_at);
      return created >= range.start && created <= range.end;
    }).length;

    return {
      totalSales,
      totalRegularSales,
      totalPOSSales,
      totalRegularOrders,
      totalPOSOrders,
      totalOrders,
      avgOrderValue,
      totalPurchases,
      totalExpenses,
      totalRevenues,
      totalRevenue,
      netProfit,
      profitMargin,
      expenseRatio,
      grossProfit,
      grossProfitMargin,
      totalTreasuryBalance,
      totalBankBalance,
      totalLiquidity,
      totalProducts,
      totalStock,
      stockValue,
      lowStockProducts: lowStockProducts.length,
      outOfStockProducts: outOfStockProducts.length,
      newCustomers
    };
  }, [salesInvoices, posInvoices, purchaseInvoices, expenses, revenues, treasuries, banks, products, customers, range]);

  // ==================== Prepare Chart Data ====================
  const salesTrendData = useMemo<ChartDataPoint[]>(() => {
    const salesMap = new Map<string, { sales: number; orders: number }>();

    const addToMap = (date: string, amount: number, count: number = 1) => {
      const existing = salesMap.get(date);
      if (existing) {
        existing.sales += amount;
        existing.orders += count;
      } else {
        salesMap.set(date, { sales: amount, orders: count });
      }
    };

    salesInvoices.forEach(inv => {
      const date = inv.created_at.split(' ')[0];
      const amount = Number(inv.total_amount);
      addToMap(date, amount, 1);
    });

    posInvoices.forEach(inv => {
      const date = inv.created_at?.split(' ')[0];
      const amount = inv.amounts?.total ? Number(inv.amounts.total) : 0;
      if (date && amount > 0) {
        addToMap(date, amount, 1);
      }
    });

    const result: ChartDataPoint[] = [];
    for (let i = 13; i >= 0; i--) {
      const date = subDays(new Date(), i);
      const dateStr = format(date, 'yyyy-MM-dd');
      const displayDate = format(date, 'MM/dd');
      const dayData = salesMap.get(dateStr) || { sales: 0, orders: 0 };
      
      result.push({
        date: displayDate,
        sales: dayData.sales,
        orders: dayData.orders
      });
    }

    return result;
  }, [salesInvoices, posInvoices]);

  const revenueVsExpensesData = useMemo(() => [
    { 
      name: language === 'ar' ? 'الإيرادات' : 'Revenue', 
      value: stats.totalRevenue, 
      fill: 'hsl(var(--accent))' 
    },
    { 
      name: language === 'ar' ? 'المصروفات' : 'Expenses', 
      value: stats.totalExpenses, 
      fill: 'hsl(var(--destructive))' 
    },
    { 
      name: language === 'ar' ? 'الربح' : 'Profit', 
      value: Math.max(0, stats.netProfit), 
      fill: 'hsl(var(--primary))' 
    }
  ], [stats, language]);

  const stockByCategory = useMemo<CategoryStock[]>(() => {
    const categoryMap = new Map<string, { stock: number; value: number }>();
    const totalValue = products.reduce((sum, p) => sum + (p.stock * Number(p.cost || 0)), 0);

    products.forEach(product => {
      const categoryName = product.category?.name || (language === 'ar' ? 'غير مصنف' : 'Uncategorized');
      const stock = product.stock;
      const value = stock * Number(product.cost || 0);
      
      const existing = categoryMap.get(categoryName);
      if (existing) {
        existing.stock += stock;
        existing.value += value;
      } else {
        categoryMap.set(categoryName, { stock, value });
      }
    });

    return Array.from(categoryMap.entries())
      .map(([name, data]) => ({ 
        name, 
        stock: data.stock, 
        value: data.value,
        percentage: totalValue > 0 ? (data.value / totalValue) * 100 : 0
      }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 6);
  }, [products, language]);

  const expensesByCategory = useMemo<ExpenseCategory[]>(() => {
    const categoryMap = new Map<string, { value: number; count: number }>();
    const totalExpense = expenses.reduce((sum, exp) => sum + Number(exp.amount), 0);

    expenses.forEach(exp => {
      const category = exp.category;
      const amount = Number(exp.amount);
      
      const existing = categoryMap.get(category);
      if (existing) {
        existing.value += amount;
        existing.count += 1;
      } else {
        categoryMap.set(category, { value: amount, count: 1 });
      }
    });

    return Array.from(categoryMap.entries())
      .map(([name, data]) => ({ 
        name, 
        value: data.value, 
        count: data.count,
        percentage: totalExpense > 0 ? (data.value / totalExpense) * 100 : 0
      }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 6);
  }, [expenses]);

  const performanceData = useMemo(() => [
    { 
      name: language === 'ar' ? 'المبيعات' : 'Sales', 
      value: 85, 
      fill: 'hsl(var(--primary))' 
    },
    { 
      name: language === 'ar' ? 'الأرباح' : 'Profits', 
      value: 72, 
      fill: 'hsl(var(--accent))' 
    },
    { 
      name: language === 'ar' ? 'الكفاءة' : 'Efficiency', 
      value: 90, 
      fill: 'hsl(var(--warning))' 
    }
  ], [language]);

  // ==================== Print Dashboard Function ====================
  const handlePrintDashboard = () => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    const printHtml = `
      <!DOCTYPE html>
      <html dir="${direction}">
      <head>
        <meta charset="utf-8">
        <title>${t.title} - ${format(new Date(), 'yyyy-MM-dd')}</title>
        <style>
          * { margin: 0; padding: 0; box-sizing: border-box; }
          body {
            font-family: 'Arial', sans-serif;
            padding: 20px;
            background: white;
            color: #333;
          }
          .header {
            text-align: center;
            margin-bottom: 30px;
            padding-bottom: 20px;
            border-bottom: 2px solid #2563eb;
          }
          .header h1 { font-size: 24px; color: #2563eb; margin-bottom: 8px; }
          .header p { color: #666; font-size: 14px; }
          .stats-grid {
            display: grid;
            grid-template-columns: repeat(4, 1fr);
            gap: 15px;
            margin-bottom: 30px;
          }
          .stat-card {
            background: #f8fafc;
            border: 1px solid #e2e8f0;
            border-radius: 12px;
            padding: 15px;
            text-align: center;
          }
          .stat-card h3 { font-size: 12px; color: #64748b; margin-bottom: 8px; }
          .stat-card .value { font-size: 24px; font-weight: bold; color: #2563eb; }
          .charts-grid {
            display: grid;
            grid-template-columns: repeat(2, 1fr);
            gap: 20px;
            margin-bottom: 30px;
          }
          .chart-container {
            border: 1px solid #e2e8f0;
            border-radius: 12px;
            padding: 15px;
          }
          .chart-title {
            font-size: 16px;
            font-weight: 600;
            margin-bottom: 15px;
            padding-bottom: 8px;
            border-bottom: 1px solid #e2e8f0;
          }
          table {
            width: 100%;
            border-collapse: collapse;
            margin-top: 15px;
          }
          th, td {
            border: 1px solid #e2e8f0;
            padding: 8px 12px;
            text-align: ${direction === 'rtl' ? 'right' : 'left'};
            font-size: 12px;
          }
          th { background: #f1f5f9; font-weight: 600; }
          .footer {
            margin-top: 30px;
            padding-top: 20px;
            border-top: 1px solid #e2e8f0;
            text-align: center;
            font-size: 12px;
            color: #94a3b8;
          }
          @media print {
            body { padding: 0; margin: 0; }
            .no-print { display: none; }
            .stat-card, .chart-container { break-inside: avoid; page-break-inside: avoid; }
          }
        </style>
      </head>
      <body>
        <div class="header">
          <h1>${localStorage.getItem('shop_name') || t.title}</h1>
          <p>${t.subtitle}</p>
          <p>${language === 'ar' ? 'الفترة من' : 'Period from'} ${dateFrom} ${language === 'ar' ? 'إلى' : 'to'} ${dateTo}</p>
          <p>${format(new Date(), 'yyyy/MM/dd HH:mm')}</p>
        </div>

        <div class="stats-grid">
          <div class="stat-card"><h3>${t.totalRevenue}</h3><div class="value">${formatCurrency(stats.totalRevenue)}</div></div>
          <div class="stat-card"><h3>${t.totalSales}</h3><div class="value">${formatCurrency(stats.totalSales)}</div></div>
          <div class="stat-card"><h3>${t.netProfit}</h3><div class="value">${formatCurrency(stats.netProfit)}</div></div>
          <div class="stat-card"><h3>${t.totalLiquidity}</h3><div class="value">${formatCurrency(stats.totalLiquidity)}</div></div>
        </div>

        <div class="charts-grid">
          <div class="chart-container">
            <div class="chart-title">💰 ${t.revenueVsExpenses}</div>
            <table>
              <thead><tr><th>${language === 'ar' ? 'البند' : 'Item'}</th><th>${language === 'ar' ? 'القيمة' : 'Amount'}</th></tr></thead>
              <tbody>
                <tr><td>${language === 'ar' ? 'الإيرادات' : 'Revenue'}</td><td>${formatCurrency(stats.totalRevenue)}</td></tr>
                <tr><td>${language === 'ar' ? 'المصروفات' : 'Expenses'}</td><td>${formatCurrency(stats.totalExpenses)}</td></tr>
                <tr><td>${language === 'ar' ? 'صافي الربح' : 'Net Profit'}</td><td>${formatCurrency(stats.netProfit)}</td></tr>
              </tbody>
            </table>
          </div>

          <div class="chart-container">
            <div class="chart-title">📦 ${t.stockDistribution}</div>
            <table>
              <thead><tr><th>${language === 'ar' ? 'التصنيف' : 'Category'}</th><th>${language === 'ar' ? 'القيمة' : 'Value'}</th></tr></thead>
              <tbody>
                ${stockByCategory.map(cat => `<tr><td>${cat.name}</td><td>${formatCurrency(cat.value)}</td></tr>`).join('')}
              </tbody>
            </table>
          </div>
        </div>

        <div class="chart-container">
          <div class="chart-title">📊 ${language === 'ar' ? 'تفصيل المصروفات' : 'Expense Breakdown'}</div>
          <table>
            <thead><tr><th>${language === 'ar' ? 'التصنيف' : 'Category'}</th><th>${language === 'ar' ? 'المبلغ' : 'Amount'}</th><th>${language === 'ar' ? 'النسبة' : 'Percentage'}</th></tr></thead>
            <tbody>
              ${expensesByCategory.map(exp => `<tr><td>${exp.name}</td><td>${formatCurrency(exp.value)}</td><td>${exp.percentage.toFixed(1)}%</td></tr>`).join('')}
            </tbody>
          </table>
        </div>

        <div class="footer">
          <p>${language === 'ar' ? 'تم إنشاء هذا التقرير بواسطة نظام إدارة الأعمال' : 'This report was generated by Business Management System'}</p>
        </div>

        <div class="no-print" style="text-align: center; margin-top: 30px;">
          <button onclick="window.print()" style="padding: 10px 30px; background: #2563eb; color: white; border: none; border-radius: 6px; cursor: pointer;">
            🖨️ ${language === 'ar' ? 'طباعة' : 'Print'}
          </button>
        </div>
      </body>
      </html>
    `;

    printWindow.document.write(printHtml);
    printWindow.document.close();
  };

  // ==================== Export Full Excel (All Sheets) ====================
  const handleExportFullExcel = () => {
    try {
      const wb = XLSX.utils.book_new();
      const now = format(new Date(), 'yyyy-MM-dd_HH-mm');

      // 1. Dashboard Summary
      const dashboardSummary = [
        ['تقرير شامل - ملخص لوحة التحكم', `الفترة: ${dateFrom} إلى ${dateTo}`],
        [`تاريخ التقرير: ${format(new Date(), 'yyyy-MM-dd HH:mm')}`],
        [],
        ['المؤشر', 'القيمة', 'الملاحظات'],
        ['إجمالي الإيرادات', stats.totalRevenue, 'المبيعات + الإيرادات الأخرى'],
        ['إجمالي المبيعات', stats.totalSales, 'فواتير عادية + نقطة بيع'],
        ['مبيعات الفواتير العادية', stats.totalRegularSales, ''],
        ['مبيعات نقطة البيع (POS)', stats.totalPOSSales, ''],
        ['إجمالي الطلبات', stats.totalOrders, ''],
        ['متوسط قيمة الطلب', stats.avgOrderValue, 'المبيعات ÷ عدد الطلبات'],
        ['المشتريات', stats.totalPurchases, ''],
        ['إجمالي المصروفات', stats.totalExpenses, ''],
        ['الإيرادات الأخرى', stats.totalRevenues, ''],
        ['صافي الربح', stats.netProfit, 'الإيرادات - المصروفات - المشتريات'],
        ['هامش الربح الصافي', `${stats.profitMargin.toFixed(2)}%`, ''],
        ['هامش الربح الإجمالي', `${stats.grossProfitMargin.toFixed(2)}%`, ''],
        ['نسبة المصروفات', `${stats.expenseRatio.toFixed(2)}%`, ''],
        [],
        ['المخزون', '', ''],
        ['عدد المنتجات', stats.totalProducts, ''],
        ['إجمالي الكمية', stats.totalStock, ''],
        ['قيمة المخزون', stats.stockValue, ''],
        ['منتجات منخفضة المخزون', stats.lowStockProducts, ''],
        ['منتجات نفدت', stats.outOfStockProducts, ''],
        [],
        ['السيولة', '', ''],
        ['إجمالي الخزائن', stats.totalTreasuryBalance, ''],
        ['إجمالي البنوك', stats.totalBankBalance, ''],
        ['إجمالي السيولة', stats.totalLiquidity, ''],
        [],
        ['العملاء', '', ''],
        ['إجمالي العملاء', customers.length, ''],
        ['عملاء جدد', stats.newCustomers, `خلال الفترة ${dateFrom} إلى ${dateTo}`]
      ];
      const dashboardWs = XLSX.utils.aoa_to_sheet(dashboardSummary);
      XLSX.utils.book_append_sheet(wb, dashboardWs, 'Dashboard_Summary');

      // 2. Sales Data
      const salesData = [
        ['التاريخ', 'رقم الفاتورة', 'العميل', 'المبلغ', 'طريقة الدفع', 'الحالة', 'النوع'],
        ...allSalesInvoices.map((inv: any) => {
          const isRegular = 'total_amount' in inv;
          return [
            safeReportDate(inv.created_at, 'yyyy-MM-dd HH:mm'),
            inv.invoice_number,
            inv.customer.name,
            isRegular ? inv.total_amount : inv.amounts?.total,
            isRegular ? inv.payment_method : inv.payments?.[0]?.method,
            isRegular ? inv.status : inv.status,
            isRegular ? (language === 'ar' ? 'فاتورة عادية' : 'Regular') : (language === 'ar' ? 'نقطة بيع' : 'POS')
          ];
        })
      ];
      const salesWs = XLSX.utils.aoa_to_sheet(salesData);
      XLSX.utils.book_append_sheet(wb, salesWs, 'Sales_Data');

      // 3. Products Inventory
      const productsData = [
        ['المنتج', 'SKU', 'التصنيف', 'الكمية', 'سعر البيع', 'سعر التكلفة', 'القيمة الإجمالية', 'مستوى إعادة الطلب'],
        ...products.slice(0, 500).map(p => [
          p.name,
          p.sku,
          p.category?.name || '-',
          p.stock,
          p.price,
          p.cost,
          p.stock * Number(p.cost || 0),
          p.reorder_level || 5
        ])
      ];
      const productsWs = XLSX.utils.aoa_to_sheet(productsData);
      XLSX.utils.book_append_sheet(wb, productsWs, 'Products_Inventory');

      // 4. Stock by Category
      const categoryStockData = [
        ['التصنيف', 'الكمية', 'القيمة', 'النسبة'],
        ...stockByCategory.map(cat => [cat.name, cat.stock, cat.value, `${cat.percentage.toFixed(1)}%`])
      ];
      const categoryWs = XLSX.utils.aoa_to_sheet(categoryStockData);
      XLSX.utils.book_append_sheet(wb, categoryWs, 'Stock_By_Category');

      // 5. Expenses Breakdown
      const expensesData = [
        ['التاريخ', 'التصنيف', 'المبلغ', 'طريقة الدفع', 'الوصف'],
        ...expenses.map(exp => [
          exp.date,
          exp.category,
          exp.amount,
          exp.payment_method_arabic || exp.payment_method,
          exp.description
        ])
      ];
      const expensesWs = XLSX.utils.aoa_to_sheet(expensesData);
      XLSX.utils.book_append_sheet(wb, expensesWs, 'Expenses');

      // 6. Treasuries Balance
      const treasuriesData = [
        ['الخزينة', 'الفرع', 'العملة', 'الرصيد', 'رئيسية', 'ملاحظات'],
        ...treasuries.map(t => [
          t.name,
          t.branch?.name || '-',
          t.currency,
          t.balance,
          t.is_main ? (language === 'ar' ? 'نعم' : 'Yes') : (language === 'ar' ? 'لا' : 'No'),
          t.notes || '-'
        ])
      ];
      const treasuriesWs = XLSX.utils.aoa_to_sheet(treasuriesData);
      XLSX.utils.book_append_sheet(wb, treasuriesWs, 'Treasuries');

      // 7. Banks Balance
      const banksData = [
        ['البنك', 'رقم الحساب', 'الفرع', 'العملة', 'الرصيد', 'IBAN', 'جهة الاتصال'],
        ...banks.map(b => [
          b.name,
          b.account_number || '-',
          b.branch?.name || '-',
          b.currency,
          b.balance,
          b.iban || '-',
          b.contact_person || '-'
        ])
      ];
      const banksWs = XLSX.utils.aoa_to_sheet(banksData);
      XLSX.utils.book_append_sheet(wb, banksWs, 'Banks');

      // 8. Sales Trend
      const trendData = [
        ['التاريخ', 'المبيعات', 'عدد الطلبات'],
        ...salesTrendData.map(day => [day.date, day.sales, day.orders])
      ];
      const trendWs = XLSX.utils.aoa_to_sheet(trendData);
      XLSX.utils.book_append_sheet(wb, trendWs, 'Sales_Trend');

      XLSX.writeFile(wb, `full_report_${now}.xlsx`);
      
      toast.success(language === 'ar' 
        ? `تم تصدير ${wb.SheetNames.length} شيت بنجاح` 
        : `${wb.SheetNames.length} sheets exported successfully`);
      
    } catch (error) {
      console.error('Export error:', error);
      toast.error(language === 'ar' ? 'حدث خطأ في التصدير' : 'Export failed');
    }
  };

  // ==================== Export Current Tab Only ====================
  const handleExportCurrentTab = () => {
    try {
      const wb = XLSX.utils.book_new();
      const now = format(new Date(), 'yyyy-MM-dd_HH-mm');
      let sheetData: any[][] = [];

      switch (activeTab) {
        case 'dashboard':
          sheetData = [
            ['ملخص لوحة التحكم', `الفترة: ${dateFrom} إلى ${dateTo}`],
            [],
            ['المؤشر', 'القيمة'],
            ['إجمالي الإيرادات', stats.totalRevenue],
            ['إجمالي المبيعات', stats.totalSales],
            ['صافي الربح', stats.netProfit],
            ['هامش الربح', `${stats.profitMargin.toFixed(1)}%`],
            ['إجمالي السيولة', stats.totalLiquidity],
            ['قيمة المخزون', stats.stockValue],
            ['عدد المنتجات', stats.totalProducts],
            ['عدد العملاء', customers.length],
            ['مبيعات الفواتير العادية', stats.totalRegularSales],
            ['مبيعات نقطة البيع', stats.totalPOSSales]
          ];
          break;
        
        case 'salesAnalysis':
          sheetData = [
            ['التاريخ', 'رقم الفاتورة', 'العميل', 'المبلغ', 'طريقة الدفع', 'النوع'],
            ...allSalesInvoices.slice(0, 500).map((inv: any) => {
              const isRegular = 'total_amount' in inv;
              return [
                safeReportDate(inv.created_at, 'yyyy-MM-dd'),
                inv.invoice_number,
                inv.customer.name,
                isRegular ? inv.total_amount : inv.amounts?.total,
                isRegular ? inv.payment_method : inv.payments?.[0]?.method,
                isRegular ? (language === 'ar' ? 'فاتورة عادية' : 'Regular') : (language === 'ar' ? 'نقطة بيع' : 'POS')
              ];
            })
          ];
          break;
        
        case 'financeAnalysis':
          sheetData = [
            ['نوع الحساب', 'الاسم', 'الرصيد', 'العملة'],
            ...treasuries.map(t => ['خزينة', t.name, t.balance, t.currency]),
            ...banks.map(b => ['بنك', b.name, b.balance, b.currency]),
            [],
            ['المصروفات', '', '', ''],
            ...expenses.map(e => [e.date, e.category, e.amount, e.payment_method])
          ];
          break;
        
        default:
          sheetData = [[`بيانات تبويب ${activeTab}`, `الفترة: ${dateFrom} إلى ${dateTo}`]];
      }

      const ws = XLSX.utils.aoa_to_sheet(sheetData);
      XLSX.utils.book_append_sheet(wb, ws, activeTab);
      XLSX.writeFile(wb, `${activeTab}_${now}.xlsx`);
      
      toast.success(language === 'ar' ? 'تم التصدير بنجاح' : 'Exported successfully');
    } catch (error) {
      console.error('Export error:', error);
      toast.error(language === 'ar' ? 'حدث خطأ في التصدير' : 'Export failed');
    }
  };

  // ==================== Export to CSV ====================
  const handleExportCSV = () => {
    try {
      const allSales = [
        ...salesInvoices.map(inv => ({
          'التاريخ': safeReportDate(inv.created_at, 'yyyy-MM-dd'),
          'رقم الفاتورة': inv.invoice_number,
          'العميل': inv.customer.name,
          'المبلغ': inv.total_amount,
          'طريقة الدفع': inv.payment_method,
          'النوع': 'فاتورة عادية'
        })),
        ...posInvoices.map(inv => ({
          'التاريخ': inv.created_at?.split(' ')[0] || '',
          'رقم الفاتورة': inv.invoice_number,
          'العميل': inv.customer.name,
          'المبلغ': inv.amounts?.total || '0',
          'طريقة الدفع': inv.payments?.[0]?.method || '',
          'النوع': 'نقطة بيع'
        }))
      ];

      if (allSales.length === 0) {
        toast.error(language === 'ar' ? 'لا توجد بيانات للتصدير' : 'No data to export');
        return;
      }

      const headers = Object.keys(allSales[0]);
      const csvContent = [
        headers.join(','),
        ...allSales.map(row => headers.map(h => `"${row[h as keyof typeof row]}"`).join(','))
      ].join('\n');

      const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `sales_data_${format(new Date(), 'yyyy-MM-dd')}.csv`;
      link.click();

      toast.success(language === 'ar' ? 'تم التصدير بنجاح' : 'Exported successfully');
    } catch (error) {
      console.error('Export error:', error);
      toast.error(language === 'ar' ? 'حدث خطأ في التصدير' : 'Export failed');
    }
  };

  // ==================== Translations ====================
  const t = {
    title: language === 'ar' ? 'التقارير والتحليلات' : 'Reports & Analytics',
    subtitle: language === 'ar' ? 'لوحة تحكم ذكاء الأعمال الشاملة' : 'Comprehensive business intelligence dashboard',
    dashboard: language === 'ar' ? 'لوحة التحكم' : 'Dashboard',
    readyReports: language === 'ar' ? 'التقارير الجاهزة' : 'Ready Reports',
    salesAnalysis: language === 'ar' ? 'تحليل المبيعات' : 'Sales Analysis',
    inventoryAnalysis: language === 'ar' ? 'المخزون' : 'Inventory',
    financeAnalysis: language === 'ar' ? 'المالية' : 'Finance',
    performance: language === 'ar' ? 'الأداء' : 'Performance',
    print: language === 'ar' ? 'طباعة' : 'Print',
    exportExcel: language === 'ar' ? 'تصدير Excel' : 'Export Excel',
    exportCSV: language === 'ar' ? 'تصدير CSV' : 'Export CSV',
    today: language === 'ar' ? 'اليوم' : 'Today',
    week: language === 'ar' ? 'أسبوع' : 'Week',
    month: language === 'ar' ? 'شهر' : 'Month',
    quarter: language === 'ar' ? 'ربع سنة' : 'Quarter',
    year: language === 'ar' ? 'سنة' : 'Year',
    custom: language === 'ar' ? 'مخصص' : 'Custom',
    from: language === 'ar' ? 'من' : 'From',
    to: language === 'ar' ? 'إلى' : 'To',
    allBranches: language === 'ar' ? 'كل الفروع' : 'All Branches',
    netMargin: language === 'ar' ? 'هامش الربح الصافي' : 'Net Margin',
    grossMargin: language === 'ar' ? 'هامش الربح الإجمالي' : 'Gross Margin',
    totalRevenue: language === 'ar' ? 'إجمالي الإيرادات' : 'Total Revenue',
    totalSales: language === 'ar' ? 'إجمالي المبيعات' : 'Total Sales',
    netProfit: language === 'ar' ? 'صافي الربح' : 'Net Profit',
    profitMargin: language === 'ar' ? 'هامش الربح' : 'Profit Margin',
    totalOrders: language === 'ar' ? 'إجمالي الطلبات' : 'Total Orders',
    avgOrderValue: language === 'ar' ? 'متوسط قيمة الطلب' : 'Avg Order Value',
    totalExpenses: language === 'ar' ? 'إجمالي المصروفات' : 'Total Expenses',
    totalPurchases: language === 'ar' ? 'المشتريات' : 'Purchases',
    totalLiquidity: language === 'ar' ? 'إجمالي الخزنة' : 'Total Liquidity',
    totalProducts: language === 'ar' ? 'إجمالي المنتجات' : 'Total Products',
    totalStock: language === 'ar' ? 'إجمالي المخزون' : 'Total Stock',
    stockValue: language === 'ar' ? 'قيمة المخزون' : 'Stock Value',
    lowStock: language === 'ar' ? 'مخزون منخفض' : 'Low Stock',
    outOfStock: language === 'ar' ? 'نفذ المخزون' : 'Out of Stock',
    treasuryBalance: language === 'ar' ? 'الخزائن' : 'Treasury',
    bankBalance: language === 'ar' ? 'البنوك' : 'Banks',
    salesTrend: language === 'ar' ? 'اتجاه المبيعات' : 'Sales Trend',
    revenueVsExpenses: language === 'ar' ? 'الإيرادات مقابل المصروفات' : 'Revenue vs Expenses',
    stockDistribution: language === 'ar' ? 'توزيع المخزون' : 'Stock Distribution',
    expenseBreakdown: language === 'ar' ? 'تفصيل المصروفات' : 'Expense Breakdown',
    comparedToPrevious: language === 'ar' ? 'مقارنة بالفترة السابقة' : 'vs previous period',
    noData: language === 'ar' ? 'لا توجد بيانات' : 'No data available',
    filter: language === 'ar' ? 'فلتر' : 'Filter',
    refresh: language === 'ar' ? 'تحديث' : 'Refresh',
    loading: language === 'ar' ? 'جاري التحميل...' : 'Loading...',
    targetAchievement: language === 'ar' ? 'تحقيق الهدف' : 'Target Achievement',
    growthRate: language === 'ar' ? 'معدل النمو' : 'Growth Rate',
    efficiency: language === 'ar' ? 'الكفاءة' : 'Efficiency',
    printReport: language === 'ar' ? 'طباعة التقرير' : 'Print Report',
    exportAll: language === 'ar' ? 'تصدير الكل (Excel)' : 'Export All (Excel)',
    exportThisTab: language === 'ar' ? 'تصدير هذا التبويب' : 'Export This Tab'
  };

  const COLORS = [
    'hsl(var(--primary))',
    'hsl(var(--accent))',
    'hsl(var(--warning))',
    'hsl(199, 89%, 48%)',
    'hsl(280, 60%, 50%)',
    'hsl(330, 70%, 50%)',
    'hsl(160, 60%, 45%)',
    'hsl(45, 90%, 50%)'
  ];

  const dateRangeOptions = [
    { value: 'today', label: t.today },
    { value: 'week', label: t.week },
    { value: 'month', label: t.month },
    { value: 'quarter', label: t.quarter },
    { value: 'year', label: t.year },
    { value: 'custom', label: t.custom }
  ];

  const isLoading = loadingSales || loadingBranches;

  // ==================== Format Functions ====================
  const formatCurrency = (value: number) => {
    return formatRegionalCurrency(value);
  };

  const formatNumber = (value: number) => {
    return new Intl.NumberFormat(language === 'ar' ? 'ar-SA' : 'en-US').format(value);
  };

  const formatCompactNumber = (value: number) => {
    if (value >= 1000000) {
      return `${(value / 1000000).toFixed(1)}M`;
    }
    if (value >= 1000) {
      return `${(value / 1000).toFixed(0)}K`;
    }
    return value.toString();
  };

  // ==================== KPI Card Component ====================
  const KPICard = ({ 
    title, 
    value, 
    icon: Icon, 
    trend, 
    trendValue, 
    color = 'primary',
    subtitle,
    progress,
    tooltip
  }: { 
    title: string; 
    value: string | number; 
    icon: any; 
    trend?: 'up' | 'down'; 
    trendValue?: string;
    color?: 'primary' | 'accent' | 'warning' | 'destructive';
    subtitle?: string;
    progress?: number;
    tooltip?: string;
  }) => {
    const colorClasses = {
      primary: 'from-primary/20 to-primary/5 border-primary/20',
      accent: 'from-accent/20 to-accent/5 border-accent/20',
      warning: 'from-warning/20 to-warning/5 border-warning/20',
      destructive: 'from-destructive/20 to-destructive/5 border-destructive/20'
    };

    const iconClasses = {
      primary: 'bg-primary/10 text-primary',
      accent: 'bg-accent/10 text-accent',
      warning: 'bg-warning/10 text-warning',
      destructive: 'bg-destructive/10 text-destructive'
    };

    return (
      <Card className={`relative overflow-hidden border bg-gradient-to-br ${colorClasses[color]} shadow-sm hover:shadow-lg transition-all duration-300 group`}>
        <div className="absolute top-0 right-0 w-24 h-24 bg-gradient-to-br from-white/5 to-transparent rounded-full -translate-y-8 translate-x-8" />
        <CardContent className="p-5">
          <div className="flex items-start justify-between">
            <div className="space-y-2 flex-1">
              <div className="flex items-center gap-2">
                <p className="text-sm font-medium text-muted-foreground">{title}</p>
                {tooltip && (
                  <TooltipProvider>
                    <UITooltip>
                      <TooltipTrigger asChild>
                        <Info size={14} className="text-muted-foreground cursor-help" />
                      </TooltipTrigger>
                      <TooltipContent>
                        <p className="text-xs max-w-xs">{tooltip}</p>
                      </TooltipContent>
                    </UITooltip>
                  </TooltipProvider>
                )}
              </div>
              <p className="text-2xl font-bold tracking-tight">{value}</p>
              {trend && trendValue && (
                <div className={`flex items-center gap-1 text-xs font-medium ${trend === 'up' ? 'text-accent' : 'text-destructive'}`}>
                  {trend === 'up' ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}
                  <span>{trendValue}</span>
                  <span className="text-muted-foreground ms-1">{t.comparedToPrevious}</span>
                </div>
              )}
              {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
              {progress !== undefined && (
                <Progress value={progress} className="h-1.5 mt-2" />
              )}
            </div>
            <div className={`p-3 rounded-xl ${iconClasses[color]} group-hover:scale-110 transition-transform`}>
              <Icon size={22} />
            </div>
          </div>
        </CardContent>
      </Card>
    );
  };

  // ==================== Mini Stat Card ====================
  const MiniStatCard = ({ 
    label, 
    value, 
    icon: Icon, 
    color,
    tooltip 
  }: { 
    label: string; 
    value: string | number; 
    icon: any; 
    color: string;
    tooltip?: string;
  }) => (
    <div className="flex items-center gap-3 p-3 rounded-lg bg-muted/30 hover:bg-muted/50 transition-colors relative group">
      <div className={`p-2 rounded-lg ${color}`}>
        <Icon size={16} />
      </div>
      <div>
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="font-semibold text-sm">{value}</p>
      </div>
      {tooltip && (
        <TooltipProvider>
          <UITooltip>
            <TooltipTrigger asChild>
              <Info size={12} className="text-muted-foreground absolute top-1 right-1 opacity-50 cursor-help" />
            </TooltipTrigger>
            <TooltipContent>
              <p className="text-xs max-w-xs">{tooltip}</p>
            </TooltipContent>
          </UITooltip>
        </TooltipProvider>
      )}
    </div>
  );

  if (isAgri) {
    const contracts = agriContractsQ.data?.data ?? [];
    const locations = agriLocationsQ.data ?? [];
    const activeContracts = contracts.filter((contract) => contract.status === 'active');
    const totalContractValue = contracts.reduce((sum, contract) => sum + Number(contract.grand_total || 0), 0);
    const totalCollected = contracts.reduce((sum, contract) => sum + Number(contract.net_paid_amount ?? contract.paid_amount ?? 0), 0);
    const totalRemaining = contracts.reduce((sum, contract) => sum + Number(contract.remaining_amount || 0), 0);
    const totalFeddans = locations.reduce((sum, location) => sum + Number(location.total_feddan || 0), 0);
    const bookedFeddans = locations.reduce((sum, location) => sum + Number(location.used_feddan || 0), 0);
    const availableFeddans = locations.reduce((sum, location) => sum + Number(location.available_feddan || 0), 0);
    const cropMap = new Map<string, number>();
    const cropFeddanMap = new Map<string, number>();
    contracts.forEach((contract) => contract.plots.forEach((plot) => plot.crops.forEach((crop) => {
      const name = crop.product_name || (language === 'ar' ? 'محصول غير مسمى' : 'Unnamed crop');
      cropMap.set(name, (cropMap.get(name) || 0) + Number(crop.total_price || 0));
      cropFeddanMap.set(name, (cropFeddanMap.get(name) || 0) + Number(crop.feddan || 0));
    })));
    const customerMap = new Map<string, number>();
    contracts.forEach((contract) => {
      const name = contract.customer?.name || (language === 'ar' ? 'عميل غير مسمى' : 'Unnamed customer');
      customerMap.set(name, (customerMap.get(name) || 0) + Number(contract.grand_total || 0));
    });
    const monthlyMap = new Map<string, { month: string; contractValue: number; collected: number }>();
    const getMonthlyBucket = (dateValue: string) => {
      const date = new Date(dateValue);
      if (Number.isNaN(date.getTime())) return null;
      const key = format(date, 'yyyy-MM');
      const bucket = monthlyMap.get(key) || { month: format(date, 'MMM yy', { locale: language === 'ar' ? ar : undefined }), contractValue: 0, collected: 0 };
      monthlyMap.set(key, bucket);
      return bucket;
    };
    contracts.forEach((contract) => {
      const contractDate = contract.start_date || contract.created_at;
      if (contractDate) {
        const bucket = getMonthlyBucket(contractDate);
        if (bucket) bucket.contractValue += Number(contract.grand_total || 0);
      }
      contract.installments.forEach((installment) => {
        if (installment.payments?.length) {
          installment.payments.forEach((payment) => {
            if (!payment.paid_at) return;
            const bucket = getMonthlyBucket(payment.paid_at);
            if (bucket) bucket.collected += Number(payment.amount || 0);
          });
        } else if (installment.paid_at && Number(installment.paid_amount || 0) > 0) {
          const bucket = getMonthlyBucket(installment.paid_at);
          if (bucket) bucket.collected += Number(installment.paid_amount || 0);
        }
      });
    });
    const monthlyChartData = Array.from(monthlyMap.entries()).sort(([a], [b]) => a.localeCompare(b)).map(([, value]) => value);
    const cropChartData = Array.from(cropMap.entries())
      .map(([name, value]) => ({ name, value, feddans: cropFeddanMap.get(name) || 0 }))
      .sort((a, b) => b.value - a.value);
    const customerChartData = Array.from(customerMap.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 6);
    const landChartData = [
      { name: language === 'ar' ? 'محجوز' : 'Booked', value: bookedFeddans, fill: '#0f766e' },
      { name: language === 'ar' ? 'متاح' : 'Available', value: availableFeddans, fill: '#a7f3d0' },
    ].filter((item) => item.value > 0);
    const totalCropValue = contracts.reduce((sum, contract) => sum + Number(contract.crops_total || 0), 0);
    const totalServicesValue = contracts.reduce((sum, contract) => sum + Number(contract.services_total || 0), 0);
    const activeInstallments = activeContracts.flatMap((contract) => contract.installments);
    const installmentPaid = activeInstallments.reduce((sum, installment) => sum + Number(installment.paid_amount || 0), 0);
    const installmentRemaining = activeInstallments.reduce((sum, installment) => sum + Number(installment.remaining || 0), 0);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const overdueInstallments = activeInstallments.filter((installment) => {
      if (!installment.due_date || Number(installment.remaining || 0) <= 0) return false;
      const dueDate = new Date(installment.due_date);
      return !Number.isNaN(dueDate.getTime()) && dueDate < today;
    });
    const overdueAmount = overdueInstallments.reduce((sum, installment) => sum + Number(installment.remaining || 0), 0);
    const installmentChartData = [
      { name: language === 'ar' ? 'تم تحصيله' : 'Collected', value: installmentPaid, fill: '#16a34a' },
      { name: language === 'ar' ? 'متبقي' : 'Remaining', value: installmentRemaining, fill: '#fbbf24' },
    ].filter((item) => item.value > 0);
    const frequencyMap = new Map<string, { name: string; contracts: number; outstanding: number }>();
    activeContracts.forEach((contract) => {
      const labels = FREQUENCY_LABELS[contract.payment_frequency];
      const frequency = frequencyMap.get(contract.payment_frequency) || {
        name: labels ? (language === 'ar' ? labels.ar : labels.en) : contract.payment_frequency,
        contracts: 0,
        outstanding: 0,
      };
      frequency.contracts += 1;
      frequency.outstanding += contract.installments.reduce((sum, installment) => sum + Number(installment.remaining || 0), 0);
      frequencyMap.set(contract.payment_frequency, frequency);
    });
    const paymentFrequencyData = Array.from(frequencyMap.values()).sort((a, b) => b.contracts - a.contracts);

    return (
      <MainLayout activeItem="reports">
        <div className="mx-auto w-full max-w-[1480px] space-y-6 pb-8" dir={direction}>
          <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-950 via-teal-900 to-cyan-900 p-6 text-white shadow-xl md:p-8">
            <div className="pointer-events-none absolute -end-10 -top-20 h-64 w-64 rounded-full bg-emerald-300/10 blur-3xl" />
            <div className="pointer-events-none absolute -bottom-28 start-1/3 h-60 w-60 rounded-full bg-cyan-300/10 blur-3xl" />
            <div className="relative z-10 flex flex-col justify-between gap-5 md:flex-row md:items-center">
              <div className="flex items-center gap-4">
                <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl border border-white/15 bg-white/10 shadow-inner">
                  <Sprout className="h-7 w-7 text-emerald-200" />
                </span>
                <div>
                  <p className="text-xs font-bold tracking-[0.16em] text-emerald-200">
                    {language === 'ar' ? 'لوحة الاستثمار الزراعي' : 'AGRICULTURAL INVESTMENT'}
                  </p>
                  <h1 className="mt-1 text-2xl font-extrabold text-white md:text-3xl">
                    {language === 'ar' ? 'مركز التقارير والمتابعة' : 'Reports & Insights'}
                  </h1>
                  <p className="mt-2 max-w-2xl text-sm leading-6 text-emerald-50/90">
                    {language === 'ar' ? 'تابع العقود، تحصيل الإيرادات، المحاصيل، العملاء والمساحات من لوحة واحدة.' : 'Track contracts, collected revenue, crops, customers and land utilization.'}
                  </p>
                </div>
              </div>
              <div className="grid min-w-48 grid-cols-2 gap-2">
                <div className="rounded-xl border border-white/10 bg-white/10 px-4 py-3">
                  <p className="text-xs text-emerald-100">{language === 'ar' ? 'عقود نشطة' : 'Active contracts'}</p>
                  <strong className="mt-1 block text-2xl text-white">{activeContracts.length}</strong>
                </div>
                <div className="rounded-xl border border-white/10 bg-white/10 px-4 py-3">
                  <p className="text-xs text-emerald-100">{language === 'ar' ? 'عملاء مستثمرون' : 'Investors'}</p>
                  <strong className="mt-1 block text-2xl text-white">{customerMap.size}</strong>
                </div>
              </div>
            </div>
          </div>

          {agriContractsQ.isLoading || agriLocationsQ.isLoading ? (
            <div className="flex h-64 items-center justify-center rounded-xl border"><div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" /></div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
                {[
                  { label: language === 'ar' ? 'قيمة العقود' : 'Contract value', value: formatRegionalCurrency(totalContractValue), detail: `${contracts.length} ${language === 'ar' ? 'عقد' : 'contracts'}`, color: 'text-slate-900 dark:text-white', icon: FileText, iconColor: 'bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300' },
                  { label: language === 'ar' ? 'قيمة المحاصيل' : 'Crop value', value: formatRegionalCurrency(totalCropValue), detail: language === 'ar' ? 'المبلغ المخصص للمحاصيل' : 'Allocated to crops', color: 'text-teal-700 dark:text-teal-300', icon: Package, iconColor: 'bg-teal-50 text-teal-700 dark:bg-teal-950/50 dark:text-teal-300' },
                  { label: language === 'ar' ? 'التحصيلات' : 'Collected revenue', value: formatRegionalCurrency(totalCollected), detail: `${totalContractValue > 0 ? Math.round((totalCollected / totalContractValue) * 100) : 0}% ${language === 'ar' ? 'من قيمة العقود' : 'of contract value'}`, color: 'text-emerald-700 dark:text-emerald-300', icon: Wallet, iconColor: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300' },
                  { label: language === 'ar' ? 'المتبقي للتحصيل' : 'Outstanding', value: formatRegionalCurrency(totalRemaining), detail: language === 'ar' ? 'أرصدة العقود القائمة' : 'Open contract balance', color: 'text-amber-700 dark:text-amber-300', icon: CreditCard, iconColor: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300' },
                  { label: language === 'ar' ? 'الأرض المتاحة' : 'Available land', value: `${formatNumber(availableFeddans)} ${language === 'ar' ? 'فدان' : 'feddans'}`, detail: `${formatNumber(bookedFeddans)} ${language === 'ar' ? 'محجوز من' : 'booked of'} ${formatNumber(totalFeddans)}`, color: 'text-violet-700 dark:text-violet-300', icon: Building2, iconColor: 'bg-violet-50 text-violet-700 dark:bg-violet-950/50 dark:text-violet-300' },
                ].map((item) => (
                  <Card key={item.label} className="overflow-hidden border-border/70 shadow-sm transition-shadow hover:shadow-md">
                    <CardContent className="flex min-h-32 items-start justify-between gap-3 p-5">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-muted-foreground">{item.label}</p>
                        <p className={`mt-2 truncate text-xl font-extrabold ${item.color}`} title={item.value}>{item.value}</p>
                        <p className="mt-2 truncate text-xs text-muted-foreground">{item.detail}</p>
                      </div>
                      <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${item.iconColor}`}><item.icon className="h-5 w-5" /></span>
                    </CardContent>
                  </Card>
                ))}
              </div>

              <section className="grid gap-4 xl:grid-cols-3">
                <Card className="xl:col-span-2">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-base">{language === 'ar' ? 'قيمة العقود والتحصيلات عبر الوقت' : 'Contract value & collections over time'}</CardTitle>
                    <p className="text-xs text-muted-foreground">{language === 'ar' ? 'قيمة العقود حسب بدايتها والتحصيلات حسب تاريخ الدفع' : 'Contract value by start date and collections by payment date'}</p>
                  </CardHeader>
                  <CardContent>
                    {monthlyChartData.length ? (
                      <div className="h-[280px] w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart data={monthlyChartData} margin={{ top: 12, right: 12, left: 8, bottom: 0 }}>
                            <defs>
                              <linearGradient id="agriContractFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#0f766e" stopOpacity={0.28} /><stop offset="95%" stopColor="#0f766e" stopOpacity={0.02} /></linearGradient>
                              <linearGradient id="agriCollectedFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#22c55e" stopOpacity={0.24} /><stop offset="95%" stopColor="#22c55e" stopOpacity={0.02} /></linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                            <XAxis dataKey="month" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }} />
                            <YAxis tickLine={false} axisLine={false} width={78} tickFormatter={(value) => formatRegionalCurrency(Number(value))} tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} />
                            <Tooltip formatter={(value: number) => formatRegionalCurrency(value)} contentStyle={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 12 }} />
                            <Legend />
                            <Area type="monotone" dataKey="contractValue" name={language === 'ar' ? 'قيمة العقود' : 'Contract value'} stroke="#0f766e" strokeWidth={3} fill="url(#agriContractFill)" />
                            <Area type="monotone" dataKey="collected" name={language === 'ar' ? 'التحصيلات' : 'Collections'} stroke="#16a34a" strokeWidth={3} fill="url(#agriCollectedFill)" />
                          </AreaChart>
                        </ResponsiveContainer>
                      </div>
                    ) : <div className="flex h-[280px] items-center justify-center text-sm text-muted-foreground">{language === 'ar' ? 'ستظهر حركة العقود بعد تسجيل بيانات مؤرخة.' : 'Contract trends will appear after dated contracts are recorded.'}</div>}
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-base">{language === 'ar' ? 'إشغال الأراضي' : 'Land utilization'}</CardTitle>
                    <p className="text-xs text-muted-foreground">{language === 'ar' ? 'المساحة المحجوزة مقارنة بالمساحة المتاحة' : 'Booked area compared with available area'}</p>
                  </CardHeader>
                  <CardContent>
                    {landChartData.length ? <div className="relative h-[230px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie data={landChartData} dataKey="value" nameKey="name" innerRadius={62} outerRadius={88} paddingAngle={4} stroke="none">
                            {landChartData.map((item) => <Cell key={item.name} fill={item.fill} />)}
                          </Pie>
                          <Tooltip formatter={(value: number) => `${formatNumber(value)} ${language === 'ar' ? 'فدان' : 'feddans'}`} />
                          <Legend verticalAlign="bottom" height={28} />
                        </PieChart>
                      </ResponsiveContainer>
                      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center pb-5">
                        <strong className="text-2xl">{totalFeddans ? Math.round((bookedFeddans / totalFeddans) * 100) : 0}%</strong>
                        <span className="text-xs text-muted-foreground">{language === 'ar' ? 'إشغال' : 'Utilized'}</span>
                      </div>
                    </div> : <div className="flex h-[230px] items-center justify-center text-sm text-muted-foreground">{language === 'ar' ? 'أضف مواقع ومساحات لعرض الرسم.' : 'Add land locations to see utilization.'}</div>}
                    <div className="grid grid-cols-2 gap-2 border-t pt-3 text-center">
                      <div><p className="text-xs text-muted-foreground">{language === 'ar' ? 'محجوز' : 'Booked'}</p><p className="mt-1 font-bold text-teal-700">{formatNumber(bookedFeddans)}</p></div>
                      <div><p className="text-xs text-muted-foreground">{language === 'ar' ? 'متاح' : 'Available'}</p><p className="mt-1 font-bold text-emerald-700">{formatNumber(availableFeddans)}</p></div>
                    </div>
                  </CardContent>
                </Card>
              </section>

              <Tabs defaultValue="crops" className="space-y-4">
                <TabsList className="h-auto flex-wrap justify-start gap-1 bg-muted/50 p-1">
                  <TabsTrigger value="crops" className="gap-2"><Package size={16} />{language === 'ar' ? 'المحاصيل' : 'Crops'}</TabsTrigger>
                  <TabsTrigger value="customers" className="gap-2"><Users size={16} />{language === 'ar' ? 'العملاء' : 'Customers'}</TabsTrigger>
                  <TabsTrigger value="contracts" className="gap-2"><FileText size={16} />{language === 'ar' ? 'العقود والتحصيلات' : 'Contracts & collections'}</TabsTrigger>
                  <TabsTrigger value="land" className="gap-2"><Building2 size={16} />{language === 'ar' ? 'الأراضي والمساحات' : 'Land & areas'}</TabsTrigger>
                </TabsList>

                <TabsContent value="crops">
                  <div className="grid gap-4 xl:grid-cols-5">
                    <Card className="xl:col-span-3">
                      <CardHeader><CardTitle className="text-base">{language === 'ar' ? 'توزيع قيمة العقود حسب المحصول' : 'Contract value by crop'}</CardTitle></CardHeader>
                      <CardContent>
                        {cropChartData.length ? <div className="h-[320px]">
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={cropChartData} layout="vertical" margin={{ top: 4, right: 12, left: 12, bottom: 4 }}>
                              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" horizontal={false} />
                              <XAxis type="number" tickFormatter={(value) => formatRegionalCurrency(Number(value))} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} />
                              <YAxis type="category" dataKey="name" width={100} tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: 'hsl(var(--foreground))' }} />
                              <Tooltip formatter={(value: number) => formatRegionalCurrency(value)} contentStyle={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 12 }} />
                              <Bar dataKey="value" name={language === 'ar' ? 'قيمة المحصول' : 'Crop value'} fill="#0f766e" radius={[0, 7, 7, 0]} barSize={24} />
                            </BarChart>
                          </ResponsiveContainer>
                        </div> : <p className="py-12 text-center text-sm text-muted-foreground">{language === 'ar' ? 'لا توجد محاصيل مرتبطة بعقود بعد' : 'No crops linked to contracts yet'}</p>}
                      </CardContent>
                    </Card>
                    <Card className="xl:col-span-2">
                      <CardHeader><CardTitle className="text-base">{language === 'ar' ? 'ملخص المحاصيل والخدمات' : 'Crop & service summary'}</CardTitle></CardHeader>
                      <CardContent className="space-y-3">
                        {cropChartData.map((crop) => (
                          <div key={crop.name} className="flex items-center justify-between gap-3 rounded-xl border p-4">
                            <div className="min-w-0"><p className="truncate font-semibold">{crop.name}</p><p className="mt-1 text-xs text-muted-foreground">{formatNumber(crop.feddans)} {language === 'ar' ? 'فدان' : 'feddans'}</p></div>
                            <strong className="shrink-0 text-teal-700">{formatRegionalCurrency(crop.value)}</strong>
                          </div>
                        ))}
                        <div className="flex items-center justify-between rounded-xl bg-muted/60 p-4">
                          <span className="text-sm font-medium">{language === 'ar' ? 'قيمة الخدمات الإضافية' : 'Additional services value'}</span>
                          <strong>{formatRegionalCurrency(totalServicesValue)}</strong>
                        </div>
                      </CardContent>
                    </Card>
                  </div>
                </TabsContent>

                <TabsContent value="customers">
                  <Card><CardHeader><CardTitle className="text-base">{language === 'ar' ? 'أعلى العملاء حسب قيمة العقود' : 'Top customers by contract value'}</CardTitle></CardHeader><CardContent>
                    {customerChartData.length ? <div className="grid gap-5 lg:grid-cols-5">
                      <div className="h-[320px] lg:col-span-3">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={customerChartData} layout="vertical" margin={{ top: 4, right: 12, left: 12, bottom: 4 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" horizontal={false} />
                            <XAxis type="number" tickFormatter={(value) => formatRegionalCurrency(Number(value))} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} />
                            <YAxis type="category" dataKey="name" width={120} tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: 'hsl(var(--foreground))' }} />
                            <Tooltip formatter={(value: number) => formatRegionalCurrency(value)} contentStyle={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 12 }} />
                            <Bar dataKey="value" name={language === 'ar' ? 'قيمة العقود' : 'Contract value'} fill="#6366f1" radius={[0, 7, 7, 0]} barSize={24} />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                      <div className="space-y-2 lg:col-span-2">
                        {customerChartData.map((customer, index) => <div key={customer.name} className="flex items-center justify-between gap-3 rounded-xl border p-4"><span className="flex min-w-0 items-center gap-3"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-indigo-50 text-sm font-bold text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300">{index + 1}</span><span className="truncate font-medium">{customer.name}</span></span><strong className="shrink-0">{formatRegionalCurrency(customer.value)}</strong></div>)}
                      </div>
                    </div> : <p className="py-8 text-center text-sm text-muted-foreground">{language === 'ar' ? 'لا يوجد عملاء مرتبطون بعقود بعد' : 'No customers linked to contracts yet'}</p>}
                  </CardContent></Card>
                </TabsContent>

                <TabsContent value="contracts">
                  <div className="grid gap-4 xl:grid-cols-5">
                    <Card className="xl:col-span-2">
                      <CardHeader className="pb-2">
                        <CardTitle className="text-base">{language === 'ar' ? 'متابعة الأقساط' : 'Installment progress'}</CardTitle>
                        <p className="text-xs text-muted-foreground">{language === 'ar' ? 'الأقساط في العقود النشطة فقط' : 'Installments from active contracts only'}</p>
                      </CardHeader>
                      <CardContent>
                        {installmentChartData.length ? (
                          <div className="relative h-[220px]">
                            <ResponsiveContainer width="100%" height="100%">
                              <PieChart>
                                <Pie data={installmentChartData} dataKey="value" nameKey="name" innerRadius={58} outerRadius={82} paddingAngle={4} stroke="none">
                                  {installmentChartData.map((item) => <Cell key={item.name} fill={item.fill} />)}
                                </Pie>
                                <Tooltip formatter={(value: number) => formatRegionalCurrency(value)} />
                                <Legend verticalAlign="bottom" height={28} />
                              </PieChart>
                            </ResponsiveContainer>
                            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center pb-5">
                              <strong className="text-xl">{formatRegionalCurrency(installmentPaid + installmentRemaining)}</strong>
                              <span className="text-xs text-muted-foreground">{language === 'ar' ? 'إجمالي الأقساط' : 'Installment total'}</span>
                            </div>
                          </div>
                        ) : <div className="flex h-[220px] items-center justify-center text-sm text-muted-foreground">{language === 'ar' ? 'لا توجد أقساط مسجلة للعقود النشطة.' : 'No installments recorded for active contracts.'}</div>}
                        <div className={`mt-3 flex items-center justify-between gap-3 rounded-xl p-4 ${overdueInstallments.length ? 'bg-red-50 text-red-800 dark:bg-red-950/40 dark:text-red-200' : 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200'}`}>
                          <div><p className="text-sm font-semibold">{language === 'ar' ? 'أقساط متأخرة' : 'Overdue installments'}</p><p className="mt-1 text-xs opacity-80">{overdueInstallments.length} {language === 'ar' ? 'قسط' : 'installments'}</p></div>
                          <strong className="text-sm">{formatRegionalCurrency(overdueAmount)}</strong>
                        </div>
                      </CardContent>
                    </Card>
                    <Card className="xl:col-span-3">
                      <CardHeader className="pb-2">
                        <CardTitle className="text-base">{language === 'ar' ? 'دورية السداد في العقود النشطة' : 'Payment frequency in active contracts'}</CardTitle>
                        <p className="text-xs text-muted-foreground">{language === 'ar' ? 'عدد العقود والمتبقي حسب دورية السداد' : 'Contract count and outstanding balance by frequency'}</p>
                      </CardHeader>
                      <CardContent>
                        {paymentFrequencyData.length ? <div className="h-[220px]">
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={paymentFrequencyData} margin={{ top: 8, right: 12, left: 8, bottom: 4 }}>
                              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                              <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }} />
                              <YAxis yAxisId="contracts" allowDecimals={false} tickLine={false} axisLine={false} width={32} tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} />
                              <YAxis yAxisId="balance" orientation="right" tickFormatter={(value) => formatRegionalCurrency(Number(value))} tickLine={false} axisLine={false} width={78} tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }} />
                              <Tooltip formatter={(value, name) => String(name) === (language === 'ar' ? 'عدد العقود' : 'Contracts') ? Number(value) : formatRegionalCurrency(Number(value))} contentStyle={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 12 }} />
                              <Legend />
                              <Bar yAxisId="contracts" dataKey="contracts" name={language === 'ar' ? 'عدد العقود' : 'Contracts'} fill="#6366f1" radius={[6, 6, 0, 0]} barSize={28} />
                              <Bar yAxisId="balance" dataKey="outstanding" name={language === 'ar' ? 'المتبقي' : 'Outstanding'} fill="#f59e0b" radius={[6, 6, 0, 0]} barSize={28} />
                            </BarChart>
                          </ResponsiveContainer>
                        </div> : <div className="flex h-[220px] items-center justify-center text-sm text-muted-foreground">{language === 'ar' ? 'لا توجد بيانات لدورية السداد بعد.' : 'No payment frequency data yet.'}</div>}
                      </CardContent>
                    </Card>
                  </div>
                  <Card>
                    <CardHeader><CardTitle className="text-base">{language === 'ar' ? 'العقود والتحصيلات' : 'Contracts & collections'}</CardTitle></CardHeader>
                    <CardContent>
                      <div className="overflow-x-auto"><Table><TableHeader><TableRow><TableHead>{language === 'ar' ? 'العقد' : 'Contract'}</TableHead><TableHead>{language === 'ar' ? 'العميل' : 'Customer'}</TableHead><TableHead>{language === 'ar' ? 'الإجمالي' : 'Total'}</TableHead><TableHead>{language === 'ar' ? 'المحصل' : 'Collected'}</TableHead><TableHead>{language === 'ar' ? 'المتبقي' : 'Remaining'}</TableHead><TableHead>{language === 'ar' ? 'الحالة' : 'Status'}</TableHead></TableRow></TableHeader><TableBody>{contracts.map((contract) => <TableRow key={contract.id}><TableCell dir="ltr" className="font-medium">{contract.contract_number}</TableCell><TableCell>{contract.customer?.name || '—'}</TableCell><TableCell>{formatRegionalCurrency(contract.grand_total)}</TableCell><TableCell className="text-emerald-600">{formatRegionalCurrency(contract.net_paid_amount ?? contract.paid_amount)}</TableCell><TableCell className="text-amber-600">{formatRegionalCurrency(contract.remaining_amount)}</TableCell><TableCell><Badge variant={contract.status === 'active' ? 'default' : 'secondary'}>{contract.status === 'active' ? language === 'ar' ? 'نشط' : 'Active' : language === 'ar' ? 'ملغي' : 'Cancelled'}</Badge></TableCell></TableRow>)}</TableBody></Table></div>
                    </CardContent>
                  </Card>
                </TabsContent>

                <TabsContent value="land">
                  <Card><CardHeader><CardTitle>{language === 'ar' ? 'الأراضي والمساحات' : 'Land & areas'}</CardTitle></CardHeader><CardContent>
                    <div className="grid gap-3 md:grid-cols-2">{locations.map((location) => <div key={location.id} className="rounded-xl border p-5"><div className="flex items-center justify-between"><p className="font-bold">{location.name}</p><Badge variant="outline">{location.available_feddan} {language === 'ar' ? 'فدان متاح' : 'feddans available'}</Badge></div><div className="mt-4 grid grid-cols-3 gap-2 text-center"><div className="rounded-lg bg-muted p-3"><p className="text-xs text-muted-foreground">{language === 'ar' ? 'الإجمالي' : 'Total'}</p><p className="mt-1 font-bold">{location.total_feddan}</p></div><div className="rounded-lg bg-muted p-3"><p className="text-xs text-muted-foreground">{language === 'ar' ? 'محجوز' : 'Booked'}</p><p className="mt-1 font-bold">{location.used_feddan}</p></div><div className="rounded-lg bg-muted p-3"><p className="text-xs text-muted-foreground">{language === 'ar' ? 'متاح' : 'Available'}</p><p className="mt-1 font-bold text-emerald-600">{location.available_feddan}</p></div></div></div>)}</div>
                  </CardContent></Card>
                </TabsContent>
              </Tabs>
            </>
          )}
        </div>
      </MainLayout>
    );
  }

  if (isLoading) {
    return (
      <MainLayout activeItem="reports">
        <div className="flex items-center justify-center h-64">
          <div className="text-center">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto"></div>
            <p className="mt-2 text-muted-foreground">{t.loading}</p>
          </div>
        </div>
      </MainLayout>
    );
  }

  const hasData = stats.totalSales > 0 || stats.totalExpenses > 0 || stats.totalProducts > 0;

  if (!hasData && !isLoading) {
    return (
      <MainLayout activeItem="reports">
        <div className="flex flex-col items-center justify-center h-64">
          <Package size={48} className="text-muted-foreground mb-4 opacity-50" />
          <h3 className="text-lg font-medium text-foreground mb-2">
            {language === 'ar' ? 'لا توجد بيانات' : 'No data available'}
          </h3>
          <p className="text-sm text-muted-foreground text-center max-w-md">
            {language === 'ar' 
              ? 'لم يتم العثور على بيانات في الفترة المحددة. حاول تغيير نطاق التاريخ.'
              : 'No data found in the selected period. Try changing the date range.'}
          </p>
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout activeItem="reports">
      <div className="space-y-6 print:p-4" dir={direction} ref={printRef}>
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-l from-[#081126] via-[#172554] to-[#0891b2] p-6 text-white shadow-lg print:hidden">
          <div className="relative z-10 flex flex-col justify-between gap-4 md:flex-row md:items-center">
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-white/15 p-3"><Zap size={24} /></div>
              <div><p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-200">Fusion X · Executive Intelligence</p><h2 className="mt-1 text-2xl font-extrabold">مركز القرار الموحد</h2><p className="mt-1 text-sm text-cyan-100">رؤية واحدة للمبيعات والمخزون والسيولة والربحية والتشغيل.</p></div>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center text-xs"><div className="rounded-lg bg-white/10 px-4 py-2"><p className="text-cyan-200">هامش الربح</p><strong className="text-lg">{stats.profitMargin.toFixed(1)}%</strong></div><div className="rounded-lg bg-white/10 px-4 py-2"><p className="text-cyan-200">طلبات</p><strong className="text-lg">{formatNumber(stats.totalOrders)}</strong></div><div className="rounded-lg bg-white/10 px-4 py-2"><p className="text-cyan-200">منخفض المخزون</p><strong className="text-lg">{stats.lowStockProducts}</strong></div></div>
          </div>
          <div className="absolute -left-12 -top-16 h-40 w-40 rounded-full bg-cyan-300/10 blur-2xl" />
        </div>
        {/* Header */}
        <div className="flex flex-col gap-4 print:hidden">
          <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-xl bg-primary/10">
                  <BarChart3 className="text-primary" size={24} />
                </div>
                <div>
                  <h1 className="text-2xl font-bold text-foreground">{t.title}</h1>
                  <p className="text-sm text-muted-foreground">{t.subtitle}</p>
                </div>
              </div>
            </div>
            
            <div className="flex items-center gap-2 flex-wrap">
              <Select value={dateRange} onValueChange={setDateRange}>
                <SelectTrigger className="w-[140px] h-9">
                  <Calendar size={14} className="me-2 text-muted-foreground" />
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {dateRangeOptions.map(opt => (
                    <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {dateRange === 'custom' && (
                <>
                  <Input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-[140px] h-9"
                  />
                  <Input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-[140px] h-9"
                  />
                </>
              )}

              <Select value={selectedBranch} onValueChange={setSelectedBranch}>
                <SelectTrigger className="w-[160px] h-9">
                  <Building2 size={14} className="me-2 text-muted-foreground" />
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t.allBranches}</SelectItem>
                  {branches.map((branch: Branch) => (
                    <SelectItem key={branch.id} value={branch.id.toString()}>
                      {branch.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {/* Buttons Group */}
              <div className="flex gap-2">
                <Button variant="default" size="sm" className="gap-2 bg-cyan-600 hover:bg-cyan-700" onClick={() => navigate('/unified-financial-reports')}>
                  <DollarSign size={16} />
                  {language === 'ar' ? 'التقرير المالي الموحد' : 'Unified Financial Report'}
                </Button>
                <Button variant="outline" size="sm" className="gap-2" onClick={handlePrintDashboard}>
                  <Printer size={16} />
                  {t.printReport}
                </Button>
                <Button variant="outline" size="sm" className="gap-2" onClick={handleExportCSV}>
                  <FileText size={16} />
                  CSV
                </Button>
                <Button variant="outline" size="sm" className="gap-2" onClick={handleExportCurrentTab}>
                  <FileSpreadsheet size={16} />
                  {t.exportThisTab}
                </Button>
                <Button variant="default" size="sm" className="gap-2 bg-emerald-600 hover:bg-emerald-700" onClick={handleExportFullExcel}>
                  <FileSpreadsheet size={16} />
                  {t.exportAll}
                </Button>
              </div>
            </div>
          </div>
        </div>

        {/* Main Tabs */}
        <Tabs value={activeTab} onValueChange={setActiveTab} className="print:hidden">
          <TabsList className="w-full flex-wrap h-auto p-1 bg-muted/50">
            <TabsTrigger value="daily" className="gap-2 data-[state=active]:bg-indigo-600 data-[state=active]:text-white">
              <Calendar size={16} />
              {language === 'ar' ? 'التقرير اليومي' : 'Daily Report'}
            </TabsTrigger>
            <TabsTrigger value="dashboard" className="gap-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
              <Activity size={16} />
              {t.dashboard}
            </TabsTrigger>
            <TabsTrigger value="readyReports" className="gap-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
              <ClipboardList size={16} />
              {t.readyReports}
            </TabsTrigger>
            <TabsTrigger value="backendReports" className="gap-2 data-[state=active]:bg-amber-500 data-[state=active]:text-white">
              <Activity size={16} />
              {language === 'ar' ? 'تقارير الباك إند' : 'Backend Reports'}
            </TabsTrigger>
            <TabsTrigger value="salesAnalysis" className="gap-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
              <ShoppingCart size={16} />
              {t.salesAnalysis}
            </TabsTrigger>
            <TabsTrigger value="financeAnalysis" className="gap-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
              <Wallet size={16} />
              {t.financeAnalysis}
            </TabsTrigger>
            <TabsTrigger value="performance" className="gap-2 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
              <Target size={16} />
              {t.performance}
            </TabsTrigger>
            <TabsTrigger value="profitLoss" className="gap-2 data-[state=active]:bg-emerald-500 data-[state=active]:text-white">
              <DollarSign size={16} />
              {language === 'ar' ? 'الأرباح والخسائر' : 'Profit & Loss'}
            </TabsTrigger>
            <TabsTrigger value="advancedSales" className="gap-2 data-[state=active]:bg-blue-500 data-[state=active]:text-white">
              <TrendingUp size={16} />
              {language === 'ar' ? 'تحليل المبيعات' : 'Sales Analysis'}
            </TabsTrigger>
            <TabsTrigger value="customerSupplier" className="gap-2 data-[state=active]:bg-violet-500 data-[state=active]:text-white">
              <Users size={16} />
              {language === 'ar' ? 'حركة العملاء/الموردين' : 'Customer/Supplier'}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="daily" className="mt-6">
            <DailyReportsDashboard />
          </TabsContent>

          {/* Dashboard Tab */}
          <TabsContent value="dashboard" className="space-y-6 mt-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <KPICard
                title={t.totalRevenue}
                value={formatCurrency(stats.totalRevenue)}
                icon={DollarSign}
                trend="up"
                trendValue="+12.5%"
                color="primary"
                tooltip={language === 'ar' 
                  ? 'إجمالي الإيرادات = المبيعات + الإيرادات الأخرى'
                  : 'Total Revenue = Sales + Other Income'}
              />
              <KPICard
                title={t.totalSales}
                value={formatCurrency(stats.totalSales)}
                icon={ShoppingCart}
                trend="up"
                trendValue="+8.2%"
                color="accent"
                subtitle={`${language === 'ar' ? 'فواتير' : 'Invoices'}: ${stats.totalRegularOrders} | ${language === 'ar' ? 'نقطة بيع' : 'POS'}: ${posInvoices.length}`}
                tooltip={language === 'ar'
                  ? 'إجمالي المبيعات من الفواتير العادية ونقطة البيع'
                  : 'Total sales from regular invoices and POS'}
              />
              <KPICard
                title={t.netProfit}
                value={formatCurrency(stats.netProfit)}
                icon={TrendingUp}
                trend={stats.netProfit >= 0 ? 'up' : 'down'}
                trendValue={`${stats.profitMargin.toFixed(1)}%`}
                color={stats.netProfit >= 0 ? 'accent' : 'destructive'}
                progress={Math.min(100, Math.max(0, stats.profitMargin))}
                tooltip={language === 'ar'
                  ? 'صافي الربح = الإيرادات - المصروفات - المشتريات'
                  : 'Net Profit = Revenue - Expenses - Purchases'}
              />
              <KPICard
                title={t.totalLiquidity}
                value={formatCurrency(stats.totalLiquidity)}
                icon={Wallet}
                color="warning"
                subtitle={`${t.treasuryBalance}: ${formatCurrency(stats.totalTreasuryBalance)}`}
                tooltip={language === 'ar'
                  ? 'إجمالي السيولة = أرصدة الخزائن + أرصدة البنوك'
                  : 'Total Liquidity = Treasury + Bank Balances'}
              />
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-3">
              <MiniStatCard
                label={t.totalOrders}
                value={formatNumber(stats.totalOrders)}
                icon={ClipboardList}
                color="bg-blue-500/10 text-blue-500"
                tooltip={language === 'ar' ? 'إجمالي عدد الطلبات' : 'Total number of orders'}
              />
              <MiniStatCard
                label={t.avgOrderValue}
                value={formatCurrency(stats.avgOrderValue)}
                icon={CreditCard}
                color="bg-purple-500/10 text-purple-500"
                tooltip={language === 'ar' ? 'متوسط قيمة الطلب = إجمالي المبيعات ÷ عدد الطلبات' : 'Average order value = Total Sales ÷ Orders'}
              />
              <MiniStatCard
                label={t.totalProducts}
                value={stats.totalProducts}
                icon={Package}
                color="bg-cyan-500/10 text-cyan-500"
                tooltip={language === 'ar' ? 'إجمالي عدد المنتجات' : 'Total number of products'}
              />
              <MiniStatCard
                label={t.totalExpenses}
                value={formatCurrency(stats.totalExpenses)}
                icon={TrendingDown}
                color="bg-red-500/10 text-red-500"
                tooltip={language === 'ar' ? 'إجمالي المصروفات' : 'Total expenses'}
              />
              <MiniStatCard
                label={t.stockValue}
                value={formatCurrency(stats.stockValue)}
                icon={Landmark}
                color="bg-emerald-500/10 text-emerald-500"
                tooltip={language === 'ar' ? 'قيمة المخزون = مجموع (الكمية × التكلفة)' : 'Stock value = Sum(Quantity × Cost)'}
              />
            </div>

            {(stats.lowStockProducts > 0 || stats.outOfStockProducts > 0) && (
              <Card className="border-warning/50 bg-warning/5">
                <CardContent className="flex items-center gap-4 py-4">
                  <div className="h-12 w-12 rounded-full bg-warning/20 flex items-center justify-center">
                    <AlertTriangle className="text-warning" size={24} />
                  </div>
                  <div>
                    <h3 className="font-semibold text-foreground">
                      {language === 'ar' ? 'تنبيه المخزون' : 'Inventory Alert'}
                    </h3>
                    <p className="text-sm text-muted-foreground">
                      {stats.lowStockProducts > 0 && (
                        <span className="me-2">{stats.lowStockProducts} {language === 'ar' ? 'منتجات منخفضة المخزون' : 'low stock products'}</span>
                      )}
                      {stats.outOfStockProducts > 0 && (
                        <span>{stats.outOfStockProducts} {language === 'ar' ? 'منتجات نفدت' : 'out of stock products'}</span>
                      )}
                    </p>
                  </div>
                </CardContent>
              </Card>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <Card className="card-elevated">
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Activity size={18} className="text-primary" />
                    {t.salesTrend}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="h-[280px]">
                    {salesTrendData.length > 0 ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={salesTrendData}>
                          <defs>
                            <linearGradient id="salesGradient" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.3}/>
                              <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0}/>
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                          <XAxis dataKey="date" stroke="hsl(var(--muted-foreground))" fontSize={12} />
                          <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} tickFormatter={(value) => formatCompactNumber(value)} />
                          <Tooltip formatter={(value: number) => formatCurrency(value)} contentStyle={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: '8px' }} />
                          <Area type="monotone" dataKey="sales" stroke="hsl(var(--primary))" strokeWidth={2} fill="url(#salesGradient)" />
                        </AreaChart>
                      </ResponsiveContainer>
                    ) : (
                      <div className="flex items-center justify-center h-full text-muted-foreground">{t.noData}</div>
                    )}
                  </div>
                </CardContent>
              </Card>

              <Card className="card-elevated">
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <PieChartIcon size={18} className="text-primary" />
                    {t.revenueVsExpenses}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="h-[280px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={revenueVsExpensesData} cx="50%" cy="50%" innerRadius={60} outerRadius={100} paddingAngle={2} dataKey="value" label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}>
                          {revenueVsExpensesData.map((entry, index) => (<Cell key={`cell-${index}`} fill={entry.fill} />))}
                        </Pie>
                        <Tooltip formatter={(value: number) => formatCurrency(value)} contentStyle={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: '8px' }} />
                        <Legend />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>

              <Card className="card-elevated">
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Package size={18} className="text-primary" />
                    {t.stockDistribution}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="h-[280px]">
                    {stockByCategory.length > 0 ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={stockByCategory} layout="vertical">
                          <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                          <XAxis type="number" stroke="hsl(var(--muted-foreground))" fontSize={12} tickFormatter={(value) => formatCompactNumber(value)} />
                          <YAxis dataKey="name" type="category" width={100} stroke="hsl(var(--muted-foreground))" fontSize={11} />
                          <Tooltip formatter={(value: number) => formatCurrency(value)} contentStyle={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: '8px' }} />
                          <Bar dataKey="value" fill="hsl(var(--primary))" radius={[0, 4, 4, 0]}>
                            {stockByCategory.map((_, index) => (<Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    ) : (
                      <div className="flex items-center justify-center h-full text-muted-foreground">{t.noData}</div>
                    )}
                  </div>
                </CardContent>
              </Card>

              <Card className="card-elevated">
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <TrendingDown size={18} className="text-destructive" />
                    {t.expenseBreakdown}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="h-[280px]">
                    {expensesByCategory.length > 0 ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie data={expensesByCategory} cx="50%" cy="50%" innerRadius={60} outerRadius={100} paddingAngle={2} dataKey="value" label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`} labelLine={false}>
                            {expensesByCategory.map((_, index) => (<Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />))}
                          </Pie>
                          <Tooltip formatter={(value: number) => formatCurrency(value)} contentStyle={{ background: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: '8px' }} />
                        </PieChart>
                      </ResponsiveContainer>
                    ) : (
                      <div className="flex items-center justify-center h-full text-muted-foreground">{t.noData}</div>
                    )}
                  </div>
                  {expensesByCategory.length > 0 && (
                    <div className="mt-4 space-y-2">
                      {expensesByCategory.slice(0, 4).map((expense, index) => (
                        <div key={index} className="flex items-center justify-between text-sm">
                          <div className="flex items-center gap-2">
                            <div className="w-3 h-3 rounded-full" style={{ backgroundColor: COLORS[index % COLORS.length] }} />
                            <span>{expense.name}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs text-muted-foreground">{expense.percentage.toFixed(1)}%</span>
                            <span className="font-mono text-xs">{formatCurrency(expense.value)}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* Ready Reports Tab */}
          <TabsContent value="readyReports" className="mt-6">
            <ReadyReports />
          </TabsContent>
          <TabsContent value="backendReports" className="mt-6">
            <BackendReportsPanel />
          </TabsContent>

          {/* Sales Analysis Tab */}
          <TabsContent value="salesAnalysis" className="space-y-6 mt-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <KPICard title={t.totalSales} value={formatCurrency(stats.totalSales)} icon={ShoppingCart} trend="up" trendValue="+15.3%" color="primary" />
              <KPICard title={t.totalOrders} value={formatNumber(stats.totalOrders)} icon={ClipboardList} trend="up" trendValue="+8" color="accent" />
              <KPICard title={t.avgOrderValue} value={formatCurrency(stats.avgOrderValue)} icon={CreditCard} color="warning" />
              <KPICard title={language === 'ar' ? 'عملاء جدد' : 'New Customers'} value={formatNumber(stats.newCustomers)} icon={Users} color="primary" />
            </div>

            <Card className="card-elevated">
              <CardHeader>
                <CardTitle>{language === 'ar' ? 'آخر المبيعات' : 'Recent Sales'}</CardTitle>
              </CardHeader>
              <CardContent>
                <ScrollArea className="h-[400px]">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{language === 'ar' ? 'التاريخ' : 'Date'}</TableHead>
                        <TableHead>{language === 'ar' ? 'رقم الفاتورة' : 'Invoice #'}</TableHead>
                        <TableHead>{language === 'ar' ? 'العميل' : 'Customer'}</TableHead>
                        <TableHead>{language === 'ar' ? 'المبلغ' : 'Amount'}</TableHead>
                        <TableHead>{language === 'ar' ? 'طريقة الدفع' : 'Payment'}</TableHead>
                        <TableHead>{language === 'ar' ? 'النوع' : 'Type'}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {allSalesInvoices.slice(0, 20).map((inv: any) => {
                        const isRegular = 'total_amount' in inv;
                        return (
                          <TableRow key={`${isRegular ? 'reg' : 'pos'}-${inv.id}`}>
                            <TableCell>{safeReportDate(inv.created_at, 'dd/MM/yyyy')}</TableCell>
                            <TableCell className="font-mono text-sm">{inv.invoice_number}</TableCell>
                            <TableCell>{inv.customer.name}</TableCell>
                            <TableCell className="font-semibold">{formatCurrency(isRegular ? Number(inv.total_amount) : Number(inv.amounts?.total || 0))}</TableCell>
                            <TableCell>
                              <Badge variant="outline">
                                {isRegular 
                                  ? (inv.payment_method === 'cash' ? (language === 'ar' ? 'نقدي' : 'Cash') :
                                     inv.payment_method === 'card' ? (language === 'ar' ? 'بطاقة' : 'Card') :
                                     inv.payment_method === 'wallet' ? (language === 'ar' ? 'محفظة' : 'Wallet') :
                                     inv.payment_method)
                                  : (inv.payments?.[0]?.method === 'cash' ? (language === 'ar' ? 'نقدي' : 'Cash') :
                                     inv.payments?.[0]?.method === 'card' ? (language === 'ar' ? 'بطاقة' : 'Card') :
                                     inv.payments?.[0]?.method === 'wallet' ? (language === 'ar' ? 'محفظة' : 'Wallet') :
                                     inv.payments?.[0]?.method || '-')}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              <Badge variant="secondary" className={isRegular ? '' : 'bg-blue-500/10 text-blue-500'}>
                                {isRegular 
                                  ? (language === 'ar' ? 'فاتورة عادية' : 'Regular')
                                  : (language === 'ar' ? 'نقطة بيع' : 'POS')}
                              </Badge>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </ScrollArea>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Finance Analysis Tab */}
          <TabsContent value="financeAnalysis" className="space-y-6 mt-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <KPICard title={t.totalRevenue} value={formatCurrency(stats.totalRevenue)} icon={TrendingUp} trend="up" trendValue="+18.5%" color="accent" />
              <KPICard title={t.totalExpenses} value={formatCurrency(stats.totalExpenses)} icon={TrendingDown} color="destructive" />
              <KPICard title={t.netProfit} value={formatCurrency(stats.netProfit)} icon={DollarSign} trend={stats.netProfit >= 0 ? 'up' : 'down'} color={stats.netProfit >= 0 ? 'primary' : 'destructive'} />
              <KPICard title={t.profitMargin} value={`${stats.profitMargin.toFixed(1)}%`} icon={Target} color="warning" progress={Math.min(100, Math.max(0, stats.profitMargin))} />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <Card className="card-elevated">
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2">
                    <Landmark size={18} className="text-primary" />
                    {t.treasuryBalance}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <ScrollArea className="h-[250px]">
                    <div className="space-y-3">
                      {treasuries.map((treasury) => (
                        <div key={treasury.id} className="flex items-center justify-between p-3 rounded-lg bg-muted/30">
                          <div className="flex items-center gap-2">
                            <Wallet size={16} className="text-primary" />
                            <span className="font-medium">{treasury.name}</span>
                          </div>
                          <span className="font-bold">{formatCurrency(treasury.balance || 0)}</span>
                        </div>
                      ))}
                      {treasuries.length === 0 && (<div className="text-center py-8 text-muted-foreground">{language === 'ar' ? 'لا توجد خزائن' : 'No treasuries'}</div>)}
                      <Separator />
                      <div className="flex items-center justify-between p-3 rounded-lg bg-primary/10">
                        <span className="font-semibold">{language === 'ar' ? 'الإجمالي' : 'Total'}</span>
                        <span className="font-bold text-primary">{formatCurrency(stats.totalTreasuryBalance)}</span>
                      </div>
                    </div>
                  </ScrollArea>
                </CardContent>
              </Card>

              <Card className="card-elevated">
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2">
                    <Building2 size={18} className="text-primary" />
                    {t.bankBalance}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <ScrollArea className="h-[250px]">
                    <div className="space-y-3">
                      {banks.map((bank) => (
                        <div key={bank.id} className="flex items-center justify-between p-3 rounded-lg bg-muted/30">
                          <div className="flex items-center gap-2">
                            <Landmark size={16} className="text-accent" />
                            <span className="font-medium">{bank.name}</span>
                          </div>
                          <span className="font-bold">{formatCurrency(bank.balance || 0)}</span>
                        </div>
                      ))}
                      {banks.length === 0 && (<div className="text-center py-8 text-muted-foreground">{language === 'ar' ? 'لا توجد بنوك' : 'No banks'}</div>)}
                      <Separator />
                      <div className="flex items-center justify-between p-3 rounded-lg bg-accent/10">
                        <span className="font-semibold">{language === 'ar' ? 'الإجمالي' : 'Total'}</span>
                        <span className="font-bold text-accent">{formatCurrency(stats.totalBankBalance)}</span>
                      </div>
                    </div>
                  </ScrollArea>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* Performance Tab */}
          <TabsContent value="performance" className="space-y-6 mt-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Card className="card-elevated">
                <CardContent className="pt-6">
                  <div className="text-center space-y-2">
                    <div className="mx-auto w-20 h-20 rounded-full bg-primary/10 flex items-center justify-center"><Target size={32} className="text-primary" /></div>
                    <h3 className="text-2xl font-bold">{stats.grossProfitMargin.toFixed(1)}%</h3>
                    <p className="text-muted-foreground">{t.grossMargin}</p>
                    <Progress value={Math.min(100, Math.max(0, stats.grossProfitMargin))} className="h-2" />
                  </div>
                </CardContent>
              </Card>
              
              <Card className="card-elevated">
                <CardContent className="pt-6">
                  <div className="text-center space-y-2">
                    <div className="mx-auto w-20 h-20 rounded-full bg-accent/10 flex items-center justify-center"><TrendingUp size={32} className="text-accent" /></div>
                    <h3 className="text-2xl font-bold text-accent">{stats.profitMargin.toFixed(1)}%</h3>
                    <p className="text-muted-foreground">{t.netMargin}</p>
                    <Progress value={Math.min(100, Math.max(0, stats.profitMargin))} className="h-2" />
                  </div>
                </CardContent>
              </Card>
              
              <Card className="card-elevated">
                <CardContent className="pt-6">
                  <div className="text-center space-y-2">
                    <div className="mx-auto w-20 h-20 rounded-full bg-warning/10 flex items-center justify-center"><Zap size={32} className="text-warning" /></div>
                    <h3 className="text-2xl font-bold">{stats.expenseRatio.toFixed(1)}%</h3>
                    <p className="text-muted-foreground">{language === 'ar' ? 'نسبة المصروفات' : 'Expense Ratio'}</p>
                    <Progress value={Math.min(100, Math.max(0, stats.expenseRatio))} className="h-2" />
                  </div>
                </CardContent>
              </Card>
            </div>

            <Card className="card-elevated">
              <CardHeader>
                <CardTitle>{language === 'ar' ? 'مؤشرات الأداء' : 'Performance Indicators'}</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="h-[300px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <RadialBarChart cx="50%" cy="50%" innerRadius="20%" outerRadius="90%" data={performanceData} startAngle={180} endAngle={0}>
                      <RadialBar label={{ fill: 'hsl(var(--foreground))', position: 'insideStart' }} background dataKey="value" />
                      <Legend iconSize={10} layout="horizontal" verticalAlign="bottom" />
                      <Tooltip />
                    </RadialBarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Advanced Reports */}
          <TabsContent value="profitLoss" className="mt-6">
            <ProfitLossReport />
          </TabsContent>

          <TabsContent value="advancedSales" className="mt-6">
            <SalesAnalysisReport />
          </TabsContent>

          <TabsContent value="customerSupplier" className="mt-6">
            <CustomerSupplierMovement />
          </TabsContent>
        </Tabs>
      </div>
    </MainLayout>
  );
};

export default Reports;
