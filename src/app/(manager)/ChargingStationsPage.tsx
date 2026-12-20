import React, { useState } from 'react';
import { Plus, Search, Zap, MapPin } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { ChargingStation, StationOwnerType } from '../../types';
import { StatusBadge } from '../../components/common/StatusBadge';
import { Modal } from '../../components/common/Modal';

export const ChargingStationsPage: React.FC = () => {
  const { stations, addStation } = useApp();
  const [search, setSearch] = useState('');
  const [ownerFilter, setOwnerFilter] = useState('All');
  const [addOpen, setAddOpen] = useState(false);

  const [form, setForm] = useState({
    name: '',
    location: '',
    city: 'Bengaluru',
    ownerType: 'Company-Owned' as StationOwnerType,
    totalConnectors: '6',
    availableConnectors: '4',
    maxPowerKw: '120',
    costPerKwh: '11.5',
  });

  const filtered = stations.filter((s) => {
    const q = search.toLowerCase();
    const matchQ = s.name.toLowerCase().includes(q) || s.location.toLowerCase().includes(q) || s.id.toLowerCase().includes(q);
    const matchOwner = ownerFilter === 'All' || s.ownerType === ownerFilter;
    return matchQ && matchOwner;
  });

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const total = Number(form.totalConnectors) || 4;
    const avail = Math.min(total, Number(form.availableConnectors) || 2);
    addStation({
      name: form.name.trim(),
      location: form.location.trim(),
      city: form.city.trim(),
      ownerType: form.ownerType,
      chargingTypes: ['CCS2', 'Type 2'],
      totalConnectors: total,
      availableConnectors: avail,
      maxPowerKw: Number(form.maxPowerKw) || 120,
      availability: avail === 0 ? 'Full' : avail <= 2 ? 'Limited' : 'Available',
      costPerKwh: Number(form.costPerKwh) || 12,
      distanceFromCenterKm: 6.5,
      compatibleModels: ['Tata Ace EV Pro', 'BYD T3 Commercial EV', 'Volvo FL Electric'],
    });
    setAddOpen(false);
    setForm({ name: '', location: '', city: 'Bengaluru', ownerType: 'Company-Owned', totalConnectors: '6', availableConnectors: '4', maxPowerKw: '120', costPerKwh: '11.5' });
  };

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-card flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row gap-3 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search station name or location..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-emerald-500"
            />
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {['All', 'Company-Owned', 'Partner', 'Public'].map((t) => (
              <button
                key={t}
                onClick={() => setOwnerFilter(t)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap ${
                  ownerFilter === t ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>
        <button
          onClick={() => setAddOpen(true)}
          className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 shrink-0"
        >
          <Plus className="w-4 h-4" /> Add Station
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filtered.map((s) => (
          <div key={s.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card hover:shadow-card-hover transition-shadow flex flex-col justify-between gap-4">
            <div>
              <div className="flex items-start justify-between gap-2 mb-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                    <Zap className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">{s.name}</h3>
                    <p className="text-[11px] text-slate-500">{s.id} • {s.ownerType}</p>
                  </div>
                </div>
                <StatusBadge status={s.availability} />
              </div>

              <p className="text-xs text-slate-600 flex items-center gap-1.5 mt-3">
                <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                {s.location}, {s.city}
              </p>

              <div className="grid grid-cols-3 gap-2 mt-4">
                <div className="bg-slate-50 rounded-lg p-2.5 text-center border border-slate-100">
                  <p className="text-[10px] text-slate-500 uppercase font-semibold">Ports</p>
                  <p className="text-sm font-bold text-slate-900 tabular-nums mt-0.5">
                    {s.availableConnectors}/{s.totalConnectors}
                  </p>
                </div>
                <div className="bg-slate-50 rounded-lg p-2.5 text-center border border-slate-100">
                  <p className="text-[10px] text-slate-500 uppercase font-semibold">Power</p>
                  <p className="text-sm font-bold text-slate-900 tabular-nums mt-0.5">{s.maxPowerKw} kW</p>
                </div>
                <div className="bg-slate-50 rounded-lg p-2.5 text-center border border-slate-100">
                  <p className="text-[10px] text-slate-500 uppercase font-semibold">Rate</p>
                  <p className="text-sm font-bold text-emerald-700 tabular-nums mt-0.5">₹{s.costPerKwh}</p>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5 pt-3 border-t border-slate-100">
              {s.chargingTypes.map((ct) => (
                <span key={ct} className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[11px] font-medium">
                  {ct}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>

      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add Charging Station">
        <form onSubmit={handleAdd} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <input required placeholder="Station Name *" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="sm:col-span-2 px-3 py-2 rounded-lg border border-slate-300 text-sm" />
            <input required placeholder="Location *" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} className="px-3 py-2 rounded-lg border border-slate-300 text-sm" />
            <input placeholder="City" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} className="px-3 py-2 rounded-lg border border-slate-300 text-sm" />
            <select value={form.ownerType} onChange={(e) => setForm({ ...form, ownerType: e.target.value as StationOwnerType })} className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white">
              <option value="Company-Owned">Company-Owned</option>
              <option value="Partner">Partner</option>
              <option value="Public">Public</option>
            </select>
            <input type="number" placeholder="Max Power (kW)" value={form.maxPowerKw} onChange={(e) => setForm({ ...form, maxPowerKw: e.target.value })} className="px-3 py-2 rounded-lg border border-slate-300 text-sm" />
            <input type="number" placeholder="Total Connectors" value={form.totalConnectors} onChange={(e) => setForm({ ...form, totalConnectors: e.target.value })} className="px-3 py-2 rounded-lg border border-slate-300 text-sm" />
            <input type="number" step="0.1" placeholder="Cost per kWh (₹)" value={form.costPerKwh} onChange={(e) => setForm({ ...form, costPerKwh: e.target.value })} className="px-3 py-2 rounded-lg border border-slate-300 text-sm" />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button type="button" onClick={() => setAddOpen(false)} className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-100">Cancel</button>
            <button type="submit" className="px-4 py-2 rounded-lg text-sm font-semibold bg-emerald-600 text-white hover:bg-emerald-700">Add Station</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
