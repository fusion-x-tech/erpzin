
import React, { useEffect, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import Sidebar from './Sidebar';
import Header from './Header';
import { SidebarProvider } from '@/contexts/SidebarContext';
import { useAuth } from '@/contexts/AuthContext';
import { cn } from '@/lib/utils';

interface MainLayoutProps {
  children: React.ReactNode;
  activeItem?: string;
}

const MainLayout: React.FC<MainLayoutProps> = ({ children, activeItem }) => {
  const navigate = useNavigate();
  const location = useLocation();

  const {
    user,
    signOut,
    enabledModules,
    modulesLoading,
  } = useAuth();

  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // تحديد العنصر النشط حسب المسار الحالي
  const getActiveFromPath = () => {
    const path = location.pathname;

    const exactPaths: Record<string, string> = {
      '/': 'dashboard',
      '/dashboard': 'dashboard',

      '/manufacturing/setup': 'manufacturingSetup',

      '/ai-assistant': 'aiAssistant',
      '/POSRetrun': 'posreturn',

      '/inventory-transfer-requests': 'inventory-transfer-requests',
      '/product-ledger': 'productLedger',

      '/employee-financial-reports': 'employee-financial-reports',
      '/unified-financial-reports': 'unified-financial-reports',
      '/warehouse-reports': 'warehouse-reports',

      '/google-integrations': 'google-integrations',
      '/access-control': 'access-control',
      '/my-access': 'my-access',
      '/super-admin': 'super-admin',
      '/representative': 'representative',

      // الاستثمار الزراعي
      '/agri-investment': 'agri-investment',
      '/agri-investment/contracts': 'agri-contracts',
      '/agri-investment/locations': 'agri-locations',
    };

    if (exactPaths[path]) {
      return exactPaths[path];
    }

    return path.slice(1);
  };

  const currentActive = activeItem || getActiveFromPath();

  useEffect(() => {
    setMobileNavOpen(false);

    const main = document.querySelector('main.app-main');

    if (main instanceof HTMLElement) {
      main.scrollTop = 0;
      main.scrollLeft = 0;
    }

    if (
      !user ||
      user.super_admin ||
      user.role?.toLowerCase() === 'admin' ||
      modulesLoading
    ) {
      return;
    }

    const moduleByPath: Record<string, string> = {
      '/inventory': 'inventory',
      '/sales': 'sales',
      '/purchasing': 'purchasing',
      '/finance': 'finance',
      '/hr': 'hr',
      '/crm': 'crm',
      '/whatsapp': 'whatsapp',

      '/google-integrations': 'google_calendar',
      '/calendar': 'google_calendar',

      '/tasks': 'tasks',
      '/reports': 'reports',

      '/employee-financial-reports': 'employee_financial_reports',
      '/warehouse-reports': 'warehouse_reports',
      '/inventory-transfer-requests': 'inventory_transfer_requests',

      '/industries': 'industries',

      '/manufacturing': 'manufacturing',
      '/manufacturing/setup': 'manufacturing',

      '/product-ledger': 'product_ledger',
      '/representative': 'representative',

      '/projects': 'projects',
      '/workflow': 'workflow',

      '/settings': 'settings',
      '/access-control': 'access_control',
      '/ai-assistant': 'ai_assistant',

      '/automotive': 'automotive_service',

      // الاستثمار الزراعي
      '/agri-investment': 'agri_investment',
      '/agri-investment/contracts': 'agri_investment',
      '/agri-investment/locations': 'agri_investment',
    };

    const module = moduleByPath[location.pathname];

    if (module && !enabledModules.includes(module)) {
      navigate('/dashboard', { replace: true });
    }
  }, [
    enabledModules,
    location.pathname,
    modulesLoading,
    navigate,
    user,
  ]);

  // التنقل بين صفحات النظام
  const handleNavigate = async (item: string) => {
    if (item === 'logout') {
      await signOut();
      navigate('/auth');
      return;
    }

    const routes: Record<string, string> = {
      dashboard: '/dashboard',

      pos: '/pos',
      posreturn: '/POSRetrun',

      inventory: '/inventory',
      'inventory-transfer-requests': '/inventory-transfer-requests',

      sales: '/sales',
      purchasing: '/purchasing',
      finance: '/finance',
      hr: '/hr',
      crm: '/crm',
      whatsapp: '/whatsapp',

      'google-integrations': '/google-integrations',
      calendar: '/calendar',

      productLedger: '/product-ledger',
      tasks: '/tasks',
      reports: '/reports',

      'employee-financial-reports': '/employee-financial-reports',
      'unified-financial-reports': '/unified-financial-reports',
      'warehouse-reports': '/warehouse-reports',

      aiAssistant: '/ai-assistant',

      industries: '/industries',

      manufacturing: '/manufacturing',
      manufacturingSetup: '/manufacturing/setup',

      projects: '/projects',
      workflow: '/workflow',

      representative: '/representative',
      automotive: '/automotive',

      settings: '/settings',
      'access-control': '/access-control',
      'my-access': '/my-access',
      'super-admin': '/super-admin',

      // الاستثمار الزراعي
      'agri-investment': '/agri-investment',
      'agri-contracts': '/agri-investment/contracts',
      'agri-locations': '/agri-investment/locations',
    };

    navigate(routes[item] || '/dashboard');
  };

  return (
    <SidebarProvider>
      <div className="app-shell flex h-screen w-full overflow-hidden bg-[#f7f9fc]">

        {mobileNavOpen && (
          <button
            aria-label="Close navigation"
            className="fixed inset-0 z-40 bg-slate-950/40 backdrop-blur-[1px] md:hidden"
            onClick={() => setMobileNavOpen(false)}
          />
        )}

        <Sidebar
          activeItem={currentActive}
          onNavigate={handleNavigate}
          mobileOpen={mobileNavOpen}
          onClose={() => setMobileNavOpen(false)}
        />

        <div className="flex-1 flex flex-col overflow-hidden min-w-0">

          <Header
            onMenuToggle={() => setMobileNavOpen((open) => !open)}
          />

          <main
            className={cn(
              'flex-1 overflow-y-auto px-3 py-4 sm:px-8 sm:py-6 lg:px-10',
              'app-main bg-[#f7f9fc]'
            )}
          >
            <div className="mx-auto w-full max-w-[1760px]">
              {children}
            </div>
          </main>

        </div>
      </div>
    </SidebarProvider>
  );
};

export default MainLayout;
