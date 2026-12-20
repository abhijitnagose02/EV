import React from 'react';
import {
  Truck,
  Users,
  Route,
  BatteryCharging,
  Zap,
  Gauge,
  Activity,
  ArrowUpRight,
  Clock,
  Sparkles,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { useApp } from '../../context/AppContext';
import {
  ENERGY_TREND_DATA,
  BATTERY_UTILIZATION_DATA,
  RECENT_ACTIVITIES,
} from '../../services/mock/mockData';
import { StatusBadge } from '../../components/common/StatusBadge';
import { BatteryBar } from '../../components/common/BatteryBar';
import { ManagerRoute } from '../../types';

interface OverviewPageProps {
  onNavigate: (route: ManagerRoute) => void;
}

export const OverviewPage: React.FC<OverviewPageProps> = ({ onNavigate }) => {
  const { vehicles, drivers, journeys, stations } = useApp();

  const totalEvs = vehicles.length;
  const availableEvs = vehicles.filter((v) => v.status === 'Available').length;
  const onJourneyEvs = vehicles.filter((v) => v.status === 'On Journey').length;
  const chargingEvs = vehicles.filter((v) => v.status === 'Charging').length;
  const maintenanceEvs = vehicles.filter((v) => v.status === 'Maintenance').length;

  const avgBattery = Math.round(
    vehicles.reduce((acc, v) => acc + v.currentBatteryPct, 0) / Math.max(1, totalEvs)
  );
  const activeDrivers = drivers.filter((d) => d.status === 'Active' || d.status === 'On Journey').length;
  const activeJourneys = journeys.filter((j) => j.status === 'Active').length;
  const totalEnergy = ENERGY_TREND_DATA.reduce((acc, d) => acc + d.consumption, 0);

  const statusPie = [
    { name: 'Available', value: availableEvs, color: '#10B981' },
    { name: 'On Journey', value: onJourneyEvs, color: '#0284C7' },
    { name: 'Charging', value: chargingEvs, color: '#F59E0B' },
    { name: 'Maintenance', value: maintenanceEvs, color: '#F43F5E' },
  ];

  const kpis = [
    { label: 'Total EVs', value: totalEvs, sub: `${availableEvs} available`, icon: Truck, color: 'text-emerald-600 bg-emerald-50' },
    { label: 'On Journey', value: onJourneyEvs, sub: `${activeJourneys} active routes`, icon: Route, color: 'text-sky-600 bg-sky-50' },
    { label: 'Active Drivers', value: `${activeDrivers}/${drivers.length}`, sub: 'Assigned & ready', icon: Users, color: 'text-indigo-600 bg-indigo-50' },
    { label: 'Avg Battery', value: `${avgBattery}%`, sub: 'Fleet state of charge', icon: BatteryCharging, color: 'text-emerald-600 bg-emerald-50' },
    { label: 'Weekly Energy', value: `${totalEnergy.toLocaleString()} kWh`, sub: '-4.2% vs baseline', icon: Zap, color: 'text-teal-600 bg-teal-50' },
    { label: 'Fleet Utilization', value: '86%', sub: 'Charging eff. 93.4%', icon: Gauge, color: 'text-amber-600 bg-amber-50' },
  ];

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-slate-950 rounded-2xl p-5 sm:p-6 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-emerald-400 text-xs font-semibold mb-1.5">
            <Sparkles className="w-3.5 h-3.5" /> Intelligent EV Scheduling
          </div>
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight">Fleet Operations Overview</h2>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            Monitor battery health, active journeys, and energy consumption across your EV corridors.
          </p>
        </div>
        <button
          onClick={() => onNavigate('optimization')}
          className="shrink-0 bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2.5 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
        >
          <Sparkles className="w-4 h-4" />
          Run Optimization
        </button>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        {kpis.map((k) => {
          const Icon = k.icon;
          return (
            <div key={k.label} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-card hover:shadow-card-hover transition-shadow">
              <div className="flex items-center justify-between mb-3">
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${k.color}`}>
                  <Icon className="w-4.5 h-4.5" />
                </div>
              </div>
              <p className="text-xs font-medium text-slate-500">{k.label}</p>
              <p className="text-xl font-bold text-slate-900 tabular-nums mt-0.5">{k.value}</p>
              <p className="text-[11px] text-slate-400 mt-1 truncate">{k.sub}</p>
            </div>
          );
        })}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Energy Consumption Trend */}
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 shadow-card">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Energy Consumption Trend</h3>
              <p className="text-xs text-slate-500">Actual vs predicted daily kWh across fleet</p>
            </div>
            <button
              onClick={() => onNavigate('analytics')}
              className="text-xs font-semibold text-emerald-600 hover:text-emerald-700 inline-flex items-center gap-1"
            >
              Details <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={ENERGY_TREND_DATA}>
                <defs>
                  <linearGradient id="energyFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10B981" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="day" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} unit=" kWh" width={62} />
                <Tooltip
                  contentStyle={{ borderRadius: 12, border: '1px solid #E2E8F0', fontSize: 12 }}
                />
                <Area
                  type="monotone"
                  dataKey="predicted"
                  name="Baseline kWh"
                  stroke="#94A3B8"
                  strokeWidth={2}
                  strokeDasharray="4 4"
                  fill="none"
                />
                <Area
                  type="monotone"
                  dataKey="consumption"
                  name="Actual kWh"
                  stroke="#059669"
                  strokeWidth={2.5}
                  fill="url(#energyFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Vehicle Availability Pie */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card flex flex-col">
          <h3 className="text-sm font-bold text-slate-900">Vehicle Availability</h3>
          <p className="text-xs text-slate-500 mb-2">Current status distribution</p>
          <div className="h-44 flex-1">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={statusPie}
                  cx="50%"
                  cy="50%"
                  innerRadius={50}
                  outerRadius={72}
                  paddingAngle={4}
                  dataKey="value"
                >
                  {statusPie.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ borderRadius: 10, border: '1px solid #E2E8F0', fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100">
            {statusPie.map((item) => (
              <div key={item.name} className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5 text-slate-600">
                  <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                  {item.name}
                </span>
                <span className="font-bold text-slate-900 tabular-nums">{item.value}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Battery Utilization Bar */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card">
          <h3 className="text-sm font-bold text-slate-900">Battery Distribution</h3>
          <p className="text-xs text-slate-500 mb-4">EV count by current SoC bracket</p>
          <div className="h-48">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={BATTERY_UTILIZATION_DATA}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="range" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} width={28} />
                <Tooltip contentStyle={{ borderRadius: 10, border: '1px solid #E2E8F0', fontSize: 12 }} />
                <Bar dataKey="count" name="EVs" fill="#0D9488" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Upcoming Journeys */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-slate-900">Active & Upcoming Journeys</h3>
            <button onClick={() => onNavigate('journeys')} className="text-xs font-semibold text-emerald-600 hover:underline">
              View all
            </button>
          </div>
          <div className="space-y-3">
            {journeys.slice(0, 4).map((j) => (
              <div key={j.id} className="p-3 rounded-xl border border-slate-100 bg-slate-50/70">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-xs font-bold text-slate-900">{j.id} • {j.vehicleId}</span>
                  <StatusBadge status={j.status} />
                </div>
                <p className="text-xs text-slate-600 truncate">
                  {j.origin} → {j.destination}
                </p>
                <div className="flex items-center justify-between mt-1.5 text-[11px] text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3 h-3" /> {j.scheduledDeparture}
                  </span>
                  <span className="font-semibold text-slate-700">{j.distanceKm} km</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Recent Activities & Charging Stations */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card flex flex-col justify-between gap-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900 mb-3">Recent Activity</h3>
            <div className="space-y-3">
              {RECENT_ACTIVITIES.map((a) => (
                <div key={a.id} className="flex items-start gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center shrink-0 mt-0.5">
                    <Activity className="w-3.5 h-3.5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-800 leading-snug">{a.title}</p>
                    <p className="text-[11px] text-slate-500">{a.meta} • {a.time}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-bold text-slate-900">Charging Network</span>
              <button onClick={() => onNavigate('charging')} className="text-xs font-semibold text-emerald-600 hover:underline">
                Manage
              </button>
            </div>
            <div className="flex items-center justify-between text-xs text-slate-600 mb-1.5">
              <span>{stations.filter((s) => s.availability === 'Available').length} of {stations.length} stations open</span>
              <span className="font-semibold text-emerald-700">
                {stations.reduce((acc, s) => acc + s.availableConnectors, 0)} free ports
              </span>
            </div>
            <BatteryBar
              percentage={
                (stations.reduce((acc, s) => acc + s.availableConnectors, 0) /
                  Math.max(1, stations.reduce((acc, s) => acc + s.totalConnectors, 0))) *
                100
              }
              showLabel={false}
              height="md"
            />
          </div>
        </div>
      </div>
    </div>
  );
};
