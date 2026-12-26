import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import PrintAuditTracker from "@/components/audit/PrintAuditTracker";
import { LanguageProvider } from "@/contexts/LanguageContext";
import { AuthProvider } from "@/contexts/AuthContext";
import { AppProvider } from "@/contexts/AppContext";
import { RegionalSettingsProvider } from "@/contexts/RegionalSettingsContext";
import ProtectedRoute from "@/components/auth/ProtectedRoute";
import Auth from "./pages/Auth";
import Dashboard from "./pages/Dashboard";
import Inventory from "./pages/Inventory";
import Purchasing from "./pages/Purchasing";
import Sales from "./pages/Sales";
import POS from "./pages/POS";
import POSRetrun from "./pages/POSRetrun";
import InventoryTransferRequests from "./pages/InventoryTransferRequests";
import Finance from "./pages/Finance";
import HR from "./pages/HR";
import CRM from "./pages/CRM";
import Reports from "./pages/Reports";
import UnifiedFinancialReports from "./pages/UnifiedFinancialReports";
import EmployeeFinancialReports from "./pages/EmployeeFinancialReports";
import Settings from "./pages/Settings";
import Industries from "./pages/Industries";
import Manufacturing from "./pages/Manufacturing";
import ManufacturingSetup from "./pages/ManufacturingSetup";
import ProductLedger from "./pages/ProductLedger";
import WarehouseReports from "./pages/WarehouseReports";
import RepresentativeDashboard from "./pages/RepresentativeDashboard";
import RepresentativeLogin from "./pages/RepresentativeLogin";
import Projects from "./pages/Projects";
import AgriInvestment from "./pages/AgriInvestment";
import Workflow from "./pages/Workflow";
import NotFound from "./pages/NotFound";
import AIAssistant from "./pages/AIAssistant";
import SuperAdmin from "./pages/SuperAdmin";
import WhatsApp from "./pages/WhatsApp";
import GoogleIntegrations from "./pages/GoogleIntegrations";
import Calendar from "./pages/Calendar";
import Tasks from "./pages/Tasks";
import AccessControl from "./pages/AccessControl";
import MyAccess from "./pages/MyAccess";
import AutomotiveService from "./pages/AutomotiveService";
import { CustomerPortal, TechnicianPortal } from "./pages/AutomotivePortals";
import { About, Contact, Home as MarketingHome, Pricing, Services, Signup } from "./pages/MarketingPages";
import { BlogArticlePage, BlogIndex } from "./pages/MarketingBlog";
import { Privacy, Terms, CookiesPolicy } from "./pages/LegalPages";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Keep the current screen and cached data when the user returns to the tab.
      // Individual queries can opt in when a live refresh is genuinely required.
      refetchOnWindowFocus: false,
    },
  },
});

const App = () => (
  <QueryClientProvider client={queryClient}>
    <LanguageProvider>
      <AuthProvider>
        <RegionalSettingsProvider>
          <AppProvider>
            <TooltipProvider>
              <Toaster />
              <Sonner />
            <BrowserRouter>
              <PrintAuditTracker />
              <Routes>
                {/* Public marketing and trial onboarding */}
                <Route path="/marketing" element={<MarketingHome />} />
                <Route path="/about" element={<About />} />
                <Route path="/services" element={<Services />} />
                <Route path="/blog" element={<BlogIndex />} />
                <Route path="/blog/:slug" element={<BlogArticlePage />} />
                <Route path="/pricing" element={<Pricing />} />
                <Route path="/contact" element={<Contact />} />
                <Route path="/signup" element={<Signup />} />
                <Route path="/privacy" element={<Privacy />} />
                <Route path="/privacy-policy" element={<Privacy />} />
                <Route path="/terms" element={<Terms />} />
                <Route path="/terms-of-service" element={<Terms />} />
                <Route path="/cookies" element={<CookiesPolicy />} />

                {/* Shared email login: tenant users and super admin are routed by role */}
                <Route path="/auth" element={<Auth />} />
                <Route path="/login" element={<Auth />} />
                <Route path="/tenant/login" element={<Auth />} />
                <Route path="/super-admin/login" element={<Auth />} />
                <Route path="/representative/login" element={<RepresentativeLogin />} />
                <Route path="/" element={<MarketingHome />} />
                <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
                <Route path="/pos" element={<ProtectedRoute><POS /></ProtectedRoute>} />
                <Route path="/inventory" element={<ProtectedRoute><Inventory /></ProtectedRoute>} />
                <Route path="/purchasing" element={<ProtectedRoute><Purchasing /></ProtectedRoute>} />
                <Route path="/sales" element={<ProtectedRoute><Sales /></ProtectedRoute>} />
                <Route path="/finance" element={<ProtectedRoute><Finance /></ProtectedRoute>} />
                <Route path="/hr" element={<ProtectedRoute><HR /></ProtectedRoute>} />
                <Route path="/crm" element={<ProtectedRoute><CRM /></ProtectedRoute>} />
                <Route path="/whatsapp" element={<ProtectedRoute><WhatsApp /></ProtectedRoute>} />
                <Route path="/google-integrations" element={<ProtectedRoute><GoogleIntegrations /></ProtectedRoute>} />
                <Route path="/calendar" element={<ProtectedRoute><Calendar /></ProtectedRoute>} />
                <Route path="/tasks" element={<ProtectedRoute><Tasks /></ProtectedRoute>} />
                <Route path="/access-control" element={<ProtectedRoute><AccessControl /></ProtectedRoute>} />
                <Route path="/my-access" element={<ProtectedRoute><MyAccess /></ProtectedRoute>} />
                <Route path="/reports" element={<ProtectedRoute><Reports /></ProtectedRoute>} />
                <Route path="/unified-financial-reports" element={<ProtectedRoute><UnifiedFinancialReports /></ProtectedRoute>} />
                <Route path="/employee-financial-reports" element={<ProtectedRoute><EmployeeFinancialReports /></ProtectedRoute>} />
                <Route path="/warehouse-reports" element={<ProtectedRoute><WarehouseReports /></ProtectedRoute>} />
                <Route path="/ai-assistant" element={<ProtectedRoute><AIAssistant /></ProtectedRoute>} />
                <Route path="/settings" element={<ProtectedRoute><Settings /></ProtectedRoute>} />
                <Route path="/industries" element={<ProtectedRoute><Industries /></ProtectedRoute>} />
                <Route path="/manufacturing" element={<ProtectedRoute><Manufacturing /></ProtectedRoute>} />
                <Route path="/manufacturing/setup" element={<ProtectedRoute><ManufacturingSetup /></ProtectedRoute>} />
                <Route path="/recipe-production" element={<Navigate to="/manufacturing/setup" replace />} />
                <Route path="/product-ledger" element={<ProtectedRoute><ProductLedger /></ProtectedRoute>} />
                <Route path="/representative" element={<ProtectedRoute><RepresentativeDashboard /></ProtectedRoute>} />
                <Route path="/projects" element={<ProtectedRoute><Projects /></ProtectedRoute>} />
                <Route path="/agri-investment" element={<ProtectedRoute><AgriInvestment /></ProtectedRoute>} />
                <Route path="/agri-investment/contracts" element={<ProtectedRoute><AgriInvestment mode="contracts" /></ProtectedRoute>} />
                <Route path="/agri-investment/locations" element={<ProtectedRoute><AgriInvestment mode="locations" /></ProtectedRoute>} />
                <Route path="/workflow" element={<ProtectedRoute><Workflow /></ProtectedRoute>} />
                <Route path="/super-admin" element={<ProtectedRoute><SuperAdmin /></ProtectedRoute>} />
                <Route path="/POSRetrun" element={<ProtectedRoute><POSRetrun /></ProtectedRoute>} />
                <Route path="/inventory-transfer-requests" element={<ProtectedRoute><InventoryTransferRequests /></ProtectedRoute>} />
                <Route path="/automotive" element={<ProtectedRoute><AutomotiveService /></ProtectedRoute>} />
                <Route path="/customer-portal" element={<CustomerPortal />} />
                <Route path="/technician-portal" element={<TechnicianPortal />} />
                {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
                <Route path="*" element={<NotFound />} />
              </Routes>
            </BrowserRouter>
          </TooltipProvider>
        </AppProvider>
      </RegionalSettingsProvider>
    </AuthProvider>
  </LanguageProvider>
</QueryClientProvider>
);

export default App;
