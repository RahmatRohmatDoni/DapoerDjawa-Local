'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';

import { useAuth } from '@/lib/auth-context';
import dynamic from 'next/dynamic';
import type { Role, Tab } from '@/types/dashboard';

const OverviewTab = dynamic(() => import('./tabs/OverviewTab'), { ssr: false, loading: () => <div className="animate-shimmer h-96 rounded-2xl bg-gray-100" /> });
const ProductsTab = dynamic(() => import('./tabs/ProductsTab'), { ssr: false, loading: () => <div className="animate-shimmer h-96 rounded-2xl bg-gray-100" /> });
const OrdersTab = dynamic(() => import('./tabs/OrdersTab'), { ssr: false, loading: () => <div className="animate-shimmer h-96 rounded-2xl bg-gray-100" /> });
const SettingsTab = dynamic(() => import('./tabs/SettingsTab'), { ssr: false, loading: () => <div className="animate-shimmer h-96 rounded-2xl bg-gray-100" /> });
const AuditTab = dynamic(() => import('./tabs/AuditTab'), { ssr: false, loading: () => <div className="animate-shimmer h-96 rounded-2xl bg-gray-100" /> });
import Sidebar from './Sidebar';

export default function DashboardClient() {
  const router = useRouter();
  const { user, role: authRole, loading: authLoading } = useAuth();
  const normalizedRole = authRole?.toLowerCase();
  const role: Role | null =
    normalizedRole === 'admin' || normalizedRole === 'owner' ? (normalizedRole as Role) : null;
  const [selectedTab, setSelectedTab] = useState<Tab | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const activeTab: Tab = selectedTab ?? (role === 'owner' ? 'overview' : 'orders');

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace('/login');
      return;
    }
    if (!role) {
      router.replace('/');
    }
  }, [authLoading, user, role, router]);

  const handleSetActiveTab = (tab: string) => {
    if (!role) return;
    const requested = tab as Tab;
    if (role === 'admin') {
      setSelectedTab(requested === 'products' || requested === 'orders' ? requested : 'orders');
      return;
    }
    if (role === 'owner') {
      setSelectedTab(['overview', 'products', 'orders', 'settings', 'audit'].includes(requested) ? requested : 'overview');
    }
  };

  if (authLoading || !role) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-shimmer text-gray-500 font-medium flex items-center gap-2">
          <div className="w-5 h-5 border-2 border-gray-500 border-t-transparent rounded-full animate-spin" />
          Memeriksa akses keamanan...
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto max-w-7xl px-3 sm:px-4 md:px-6 pt-20 sm:pt-24 md:pt-32 pb-16 flex flex-col md:flex-row gap-4 md:gap-8">
      {/* Mobile hamburger */}
      <button
        type="button"
        onClick={() => setSidebarOpen(true)}
        className="md:hidden flex items-center gap-2 self-start px-3 py-2 rounded-lg border border-gray-200 bg-white shadow-sm text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
        aria-label="Buka menu"
      >
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
        </svg>
        Menu
      </button>

      <Sidebar
        role={role}
        activeTab={activeTab}
        setActiveTab={handleSetActiveTab}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />
      <div className="flex-1 flex flex-col min-h-0 min-w-0 w-full">
        {activeTab === 'overview' && role === 'owner' && <OverviewTab />}
        {activeTab === 'products' && (role === 'owner' || role === 'admin') && <ProductsTab />}
        {activeTab === 'orders' && (role === 'owner' || role === 'admin') && <OrdersTab />}
        {activeTab === 'settings' && role === 'owner' && <SettingsTab />}
        {activeTab === 'audit' && role === 'owner' && <AuditTab />}
      </div>
    </div>
  );
}
