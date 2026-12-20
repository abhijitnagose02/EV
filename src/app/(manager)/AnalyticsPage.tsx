import React, { useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { MONTHLY_ANALYTICS_DATA, ENERGY_TREND_DATA } from '../../services/mock/mockData';
import { useApp } from '../../context/AppContext';

export const AnalyticsPage: React.FC = () => {
  const { vehicles, drivers } = useApp();
  const [period, setPeriod] = useState<'6M' | '30D' | '7D'>('6M');

  const avgEfficiency = (
    vehicles.reduce((acc, v) => acc + v.efficiencyKwhPerKm, 0) / Math.max(1, vehicles.length)
  ).toFixed(2);
  const avgHealth = Math.round(
    vehicles.reduce((acc, v) => acc + v.batteryHealthPct, 0) / Math.max(1, vehicles.length)
  );
  const avgDriverScore = Math.round(
    drivers.reduce((acc, d) => acc + d.avgEfficiencyScore, 0) / Math.max(1, drivers.length)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Energy & Fleet Performance Analytics</h2>
          <p className="text-xs text-slate-500">Predicted vs actual energy utilization, charging cost, and efficiency metrics</p>
        </div>
        <div className="flex items-center gap-1.5 bg-white border border-slate-200 p-1 rounded-xl self-start">
          {(['7D', '30D', '6M'] as const).map((p) => (
            <button
              key={p}
              onClick={() => setPeriod(p)}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                period === p ? 'bg-emerald-600 text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {p}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Avg Energy / km', value: `${avgEfficiency} kWh/km`, sub: 'Fleet-wide average' },
          { label: 'Avg Battery Health', value: `${avgHealth}%`, sub: 'Across all active EVs' },
          { label: 'Charging Efficiency', value: '93.4%', sub: '+1.8% vs last month' },
          { label: 'Driver Efficiency Score', value: `${avgDriverScore}/100`, sub: 'Eco-driving index' },
        ].map((card) => (
          <div key={card.label} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-card">
            <p className="text-xs font-medium text-slate-500">{card.label}</p>
            <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1">{card.value}</p>
            <p className="text-[11px] text-emerald-600 font-medium mt-1">{card.sub}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card">
          <h3 className="text-sm font-bold text-slate-900 mb-1">Predicted vs Actual Energy (kWh)</h3>
          <p className="text-xs text-slate-500 mb-4">Monthly energy consumption comparison</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={MONTHLY_ANALYTICS_DATA}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} width={52} />
                <Tooltip contentStyle={{ borderRadius: 10, border: '1px solid #E2E8F0', fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Area type="monotone" dataKey="predicted" name="Predicted kWh" stroke="#94A3B8" fill="#F1F5F9" strokeDasharray="4 4" />
                <Area type="monotone" dataKey="kwh" name="Actual kWh" stroke="#059669" fill="#D1FAE5" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card">
          <h3 className="text-sm font-bold text-slate-900 mb-1">Daily Charging Cost (₹)</h3>
          <p className="text-xs text-slate-500 mb-4">Depot & corridor charging spend</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={ENERGY_TREND_DATA}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="day" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} width={50} />
                <Tooltip contentStyle={{ borderRadius: 10, border: '1px solid #E2E8F0', fontSize: 12 }} />
                <Bar dataKey="chargingCost" name="Charging Cost (₹)" fill="#0D9488" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5 shadow-card">
          <h3 className="text-sm font-bold text-slate-900 mb-1">Fleet Utilization Rate (%)</h3>
          <p className="text-xs text-slate-500 mb-4">Steady improvement through smart EV scheduling</p>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={MONTHLY_ANALYTICS_DATA}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis domain={[60, 100]} tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} width={40} unit="%" />
                <Tooltip contentStyle={{ borderRadius: 10, border: '1px solid #E2E8F0', fontSize: 12 }} />
                <Line type="monotone" dataKey="utilization" name="Utilization %" stroke="#059669" strokeWidth={3} dot={{ r: 4, fill: '#059669' }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
};
