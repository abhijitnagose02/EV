import React, { useState } from 'react';
import {
  LayoutDashboard,
  Building2,
  Truck,
  Users,
  Route,
  Zap,
  Sparkles,
  BarChart3,
  Settings,
  LogOut,
  Bell,
  Menu,
  X,
  ChevronRight,
} from 'lucide-react';
import { Logo } from '../../components/common/Logo';
import { useApp } from '../../context/AppContext';
import { ManagerRoute } from '../../types';

interface ManagerLayoutProps {
  activeRoute: ManagerRoute;
  onNavigate: (route: ManagerRoute) => void;
  children: React.ReactNode;
}

const NAV_ITEMS: { id: ManagerRoute; label: string; icon: React.FC<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Overview', icon: LayoutDashboard },
  { id: 'company', label: 'Company Profile', icon: Building2 },
  { id: 'fleet', label: 'Fleet Management', icon: Truck },
  { id: 'drivers', label: 'Driver Management', icon: Users },
  { id: 'journeys', label: 'Journey Management', icon: Route },
  { id: 'charging', label: 'Charging Stations', icon: Zap },
  { id: 'optimization', label: 'Fleet Optimization', icon: Sparkles },
  { id: 'analytics', label: 'Analytics & Reports', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const ManagerLayout: React.FC<ManagerLayoutProps> = ({ activeRoute, onNavigate, children }) => {
  const { company, logout, addToast } = useApp();
  const [mobileOpen, setMobileOpen] = useState(false);

  const currentLabel = NAV_ITEMS.find((i) => i.id === activeRoute)?.label || 'Overview';

  const SidebarContent = (
    <div className="flex flex-col h-full bg-slate-950 text-slate-300">
      <div className="px-5 py-5 border-b border-slate-800/80 flex items-center justify-between">
        <Logo variant="light" size="md" showSubtitle />
        <button
          onClick={() => setMobileOpen(false)}
          className="lg:hidden text-slate-400 hover:text-white p-1"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        <p className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
          Fleet Workspace
        </p>
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeRoute === item.id;
          return (
            <button
              key={item.id}
              onClick={() => {
                onNavigate(item.id);
                setMobileOpen(false);
              }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                active
                  ? 'bg-emerald-600/15 text-emerald-400 border border-emerald-500/20'
                  : 'text-slate-400 hover:text-white hover:bg-white/5 border border-transparent'
              }`}
            >
              <Icon className={`w-4.5 h-4.5 shrink-0 ${active ? 'text-emerald-400' : ''}`} />
              <span className="truncate">{item.label}</span>
              {active && <ChevronRight className="w-3.5 h-3.5 ml-auto text-emerald-400" />}
            </button>
          );
        })}
      </div>

      <div className="p-3 border-t border-slate-800/80">
        <div className="p-3 rounded-xl bg-white/5 mb-2">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-emerald-400">
            Company ID
          </p>
          <p className="text-sm font-bold text-white tabular-nums mt-0.5">{company.companyId}</p>
          <p className="text-[11px] text-slate-400 truncate mt-0.5">{company.name}</p>
        </div>
        <button
          onClick={logout}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
        >
          <LogOut className="w-4 h-4" />
          Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {SidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/60" onClick={() => setMobileOpen(false)} />
          <aside className="relative w-64 max-w-[85vw] h-full z-10 shadow-xl">
            {SidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-16 bg-white/90 backdrop-blur border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold text-slate-900 truncate">{currentLabel}</h1>
              <p className="hidden sm:block text-[11px] text-slate-500 truncate">
                {company.name} • Company Manager Portal
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              onClick={() => addToast('Notifications', 'All fleet alerts are up to date (2 active journeys).', 'info')}
              className="relative p-2 rounded-xl text-slate-600 hover:bg-slate-100 transition-colors"
              title="Notifications"
            >
              <Bell className="w-5 h-5" />
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-white" />
            </button>

            <div className="flex items-center gap-2.5 pl-2 border-l border-slate-200">
              <div className="w-8 h-8 rounded-full bg-emerald-600 text-white text-xs font-bold flex items-center justify-center">
                {company.managerName
                  .split(' ')
                  .map((n) => n[0])
                  .join('')
                  .slice(0, 2)
                  .toUpperCase()}
              </div>
              <div className="hidden md:block leading-tight">
                <p className="text-xs font-semibold text-slate-900">{company.managerName}</p>
                <p className="text-[11px] text-slate-500">{company.managerDesignation}</p>
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto animate-fade-in">
          {children}
        </main>
      </div>
    </div>
  );
};
