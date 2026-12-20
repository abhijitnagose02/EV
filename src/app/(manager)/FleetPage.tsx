import React, { useState } from 'react';
import { Plus, Search, Trash2, Edit2, Eye, Battery, Gauge, MapPin, Zap } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Vehicle, VehicleStatus } from '../../types';
import { StatusBadge } from '../../components/common/StatusBadge';
import { BatteryBar } from '../../components/common/BatteryBar';
import { Modal } from '../../components/common/Modal';

export const FleetPage: React.FC = () => {
  const { vehicles, drivers, addVehicle, updateVehicle, deleteVehicle } = useApp();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Vehicle | null>(null);
  const [viewing, setViewing] = useState<Vehicle | null>(null);

  const [form, setForm] = useState({
    registrationNumber: '',
    model: 'Tata Ace EV Pro',
    batteryCapacityKwh: '85',
    currentBatteryPct: '80',
    maxRangeKm: '310',
    chargingType: 'CCS2' as Vehicle['chargingType'],
    maxChargingPowerKw: '60',
    status: 'Available' as VehicleStatus,
    assignedDriverId: '',
    location: 'Bellandur Depot A',
  });

  const filtered = vehicles.filter((v) => {
    const q = search.toLowerCase();
    const matchQ =
      v.id.toLowerCase().includes(q) ||
      v.model.toLowerCase().includes(q) ||
      v.registrationNumber.toLowerCase().includes(q);
    const matchStatus = statusFilter === 'All' || v.status === statusFilter;
    return matchQ && matchStatus;
  });

  const openAdd = () => {
    setEditing(null);
    setForm({
      registrationNumber: '',
      model: 'Tata Ace EV Pro',
      batteryCapacityKwh: '85',
      currentBatteryPct: '85',
      maxRangeKm: '312',
      chargingType: 'CCS2',
      maxChargingPowerKw: '60',
      status: 'Available',
      assignedDriverId: '',
      location: 'Bellandur Depot A',
    });
    setFormOpen(true);
  };

  const openEdit = (v: Vehicle) => {
    setEditing(v);
    setForm({
      registrationNumber: v.registrationNumber,
      model: v.model,
      batteryCapacityKwh: String(v.batteryCapacityKwh),
      currentBatteryPct: String(v.currentBatteryPct),
      maxRangeKm: String(v.maxRangeKm),
      chargingType: v.chargingType,
      maxChargingPowerKw: String(v.maxChargingPowerKw),
      status: v.status,
      assignedDriverId: v.assignedDriverId || '',
      location: v.location,
    });
    setFormOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.registrationNumber.trim() || !form.model.trim()) return;
    const cap = Number(form.batteryCapacityKwh) || 85;
    const pct = Math.max(0, Math.min(100, Number(form.currentBatteryPct) || 0));
    const maxR = Number(form.maxRangeKm) || 300;
    const estR = Math.round((pct / 100) * maxR);

    if (editing) {
      updateVehicle(editing.id, {
        registrationNumber: form.registrationNumber.trim(),
        model: form.model.trim(),
        batteryCapacityKwh: cap,
        currentBatteryPct: pct,
        maxRangeKm: maxR,
        estimatedRangeKm: estR,
        chargingType: form.chargingType,
        maxChargingPowerKw: Number(form.maxChargingPowerKw) || 60,
        status: form.status,
        assignedDriverId: form.assignedDriverId || undefined,
        location: form.location.trim(),
      });
    } else {
      addVehicle({
        registrationNumber: form.registrationNumber.trim(),
        model: form.model.trim(),
        batteryCapacityKwh: cap,
        currentBatteryPct: pct,
        maxRangeKm: maxR,
        estimatedRangeKm: estR,
        chargingType: form.chargingType,
        maxChargingPowerKw: Number(form.maxChargingPowerKw) || 60,
        status: form.status,
        assignedDriverId: form.assignedDriverId || undefined,
        location: form.location.trim() || 'Main Depot',
        efficiencyKwhPerKm: Number((cap / maxR).toFixed(2)),
        odometerKm: 0,
        batteryHealthPct: 100,
      });
    }
    setFormOpen(false);
  };

  const getDriverName = (id?: string) => drivers.find((d) => d.id === id)?.name || 'Unassigned';

  return (
    <div className="space-y-5">
      {/* Header Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-card flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row gap-3 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search EV ID, model, reg no..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-emerald-500"
            />
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
            {['All', 'Available', 'On Journey', 'Charging', 'Maintenance'].map((s) => (
              <button
                key={s}
                onClick={() => setStatusFilter(s)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                  statusFilter === s
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        </div>
        <button
          onClick={openAdd}
          className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 shrink-0 transition-colors"
        >
          <Plus className="w-4 h-4" /> Add EV
        </button>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3.5 px-4">Vehicle</th>
                <th className="py-3.5 px-4">Battery SoC</th>
                <th className="py-3.5 px-4">Range / Cap</th>
                <th className="py-3.5 px-4">Charging</th>
                <th className="py-3.5 px-4">Assigned Driver</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.map((v) => (
                <tr key={v.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="py-3.5 px-4">
                    <div className="font-semibold text-slate-900">{v.model}</div>
                    <div className="text-xs text-slate-500 tabular-nums">
                      {v.id} • {v.registrationNumber}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 min-w-[140px]">
                    <BatteryBar percentage={v.currentBatteryPct} />
                  </td>
                  <td className="py-3.5 px-4 tabular-nums">
                    <div className="font-medium text-slate-900">{v.estimatedRangeKm} km</div>
                    <div className="text-xs text-slate-500">{v.batteryCapacityKwh} kWh pack</div>
                  </td>
                  <td className="py-3.5 px-4 text-xs text-slate-600">
                    <div className="font-semibold text-slate-800">{v.chargingType}</div>
                    <div>Max {v.maxChargingPowerKw} kW</div>
                  </td>
                  <td className="py-3.5 px-4 text-xs font-medium text-slate-700">
                    {getDriverName(v.assignedDriverId)}
                  </td>
                  <td className="py-3.5 px-4">
                    <StatusBadge status={v.status} />
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="flex items-center justify-end gap-1">
                      <button
                        onClick={() => setViewing(v)}
                        className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                        title="View Details"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => openEdit(v)}
                        className="p-1.5 rounded-lg text-slate-500 hover:bg-emerald-50 hover:text-emerald-700"
                        title="Edit"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => deleteVehicle(v.id)}
                        className="p-1.5 rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                        title="Delete"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-sm text-slate-500">
                    No electric vehicles match your search or filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit Modal */}
      <Modal open={formOpen} onClose={() => setFormOpen(false)} title={editing ? `Edit ${editing.id}` : 'Add Electric Vehicle'}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="text-xs font-semibold text-slate-700 mb-1 block">Registration Number *</label>
              <input
                required
                value={form.registrationNumber}
                onChange={(e) => setForm({ ...form, registrationNumber: e.target.value })}
                placeholder="KA-01-EV-9999"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700 mb-1 block">Vehicle Model *</label>
              <input
                required
                value={form.model}
                onChange={(e) => setForm({ ...form, model: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700 mb-1 block">Battery Capacity (kWh)</label>
              <input
                type="number"
                value={form.batteryCapacityKwh}
                onChange={(e) => setForm({ ...form, batteryCapacityKwh: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700 mb-1 block">Current Battery (%)</label>
              <input
                type="number"
                min={0}
                max={100}
                value={form.currentBatteryPct}
                onChange={(e) => setForm({ ...form, currentBatteryPct: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700 mb-1 block">Max Range (km)</label>
              <input
                type="number"
                value={form.maxRangeKm}
                onChange={(e) => setForm({ ...form, maxRangeKm: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700 mb-1 block">Charging Type</label>
              <select
                value={form.chargingType}
                onChange={(e) => setForm({ ...form, chargingType: e.target.value as Vehicle['chargingType'] })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:border-emerald-500"
              >
                <option value="CCS2">CCS2</option>
                <option value="Type 2">Type 2</option>
                <option value="CHAdeMO">CHAdeMO</option>
                <option value="GB/T">GB/T</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700 mb-1 block">Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as VehicleStatus })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:border-emerald-500"
              >
                <option value="Available">Available</option>
                <option value="On Journey">On Journey</option>
                <option value="Charging">Charging</option>
                <option value="Maintenance">Maintenance</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700 mb-1 block">Assigned Driver</label>
              <select
                value={form.assignedDriverId}
                onChange={(e) => setForm({ ...form, assignedDriverId: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:border-emerald-500"
              >
                <option value="">Unassigned</option>
                {drivers.map((d) => (
                  <option key={d.id} value={d.id}>{d.name} ({d.id})</option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button type="button" onClick={() => setFormOpen(false)} className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-100">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-lg text-sm font-semibold bg-emerald-600 text-white hover:bg-emerald-700">
              {editing ? 'Save Changes' : 'Add EV'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Detail View Modal */}
      <Modal open={!!viewing} onClose={() => setViewing(null)} title={viewing ? `${viewing.id} • ${viewing.model}` : ''} subtitle={viewing?.registrationNumber}>
        {viewing && (
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <StatusBadge status={viewing.status} size="md" />
              <span className="text-xs text-slate-500 flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-emerald-600" /> {viewing.location}
              </span>
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
              <p className="text-xs font-semibold text-slate-600 mb-2">Current Battery State of Charge</p>
              <BatteryBar percentage={viewing.currentBatteryPct} height="lg" />
              <div className="grid grid-cols-3 gap-3 mt-4 text-center">
                <div className="bg-white rounded-lg p-2.5 border border-slate-100">
                  <Battery className="w-4 h-4 mx-auto text-emerald-600 mb-1" />
                  <p className="text-xs text-slate-500">Capacity</p>
                  <p className="text-sm font-bold text-slate-900">{viewing.batteryCapacityKwh} kWh</p>
                </div>
                <div className="bg-white rounded-lg p-2.5 border border-slate-100">
                  <Gauge className="w-4 h-4 mx-auto text-sky-600 mb-1" />
                  <p className="text-xs text-slate-500">Est. Range</p>
                  <p className="text-sm font-bold text-slate-900">{viewing.estimatedRangeKm} km</p>
                </div>
                <div className="bg-white rounded-lg p-2.5 border border-slate-100">
                  <Zap className="w-4 h-4 mx-auto text-amber-600 mb-1" />
                  <p className="text-xs text-slate-500">Max Charge</p>
                  <p className="text-sm font-bold text-slate-900">{viewing.maxChargingPowerKw} kW</p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl border border-slate-200">
                <p className="text-slate-500">Battery Health</p>
                <p className="font-bold text-emerald-700 text-sm mt-0.5">{viewing.batteryHealthPct}%</p>
              </div>
              <div className="p-3 rounded-xl border border-slate-200">
                <p className="text-slate-500">Efficiency</p>
                <p className="font-bold text-slate-900 text-sm mt-0.5">{viewing.efficiencyKwhPerKm} kWh/km</p>
              </div>
              <div className="p-3 rounded-xl border border-slate-200">
                <p className="text-slate-500">Odometer</p>
                <p className="font-bold text-slate-900 text-sm mt-0.5">{viewing.odometerKm.toLocaleString()} km</p>
              </div>
              <div className="p-3 rounded-xl border border-slate-200">
                <p className="text-slate-500">Assigned Driver</p>
                <p className="font-bold text-slate-900 text-sm mt-0.5">{getDriverName(viewing.assignedDriverId)}</p>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
