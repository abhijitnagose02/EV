import React, { useState } from 'react';
import { Plus, Search, Eye, Edit2, KeyRound, Power } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Driver } from '../../types';
import { StatusBadge } from '../../components/common/StatusBadge';
import { Modal } from '../../components/common/Modal';

export const DriversPage: React.FC = () => {
  const { drivers, vehicles, addDriver, updateDriver, addToast } = useApp();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Driver | null>(null);
  const [viewing, setViewing] = useState<Driver | null>(null);

  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    licenseNumber: '',
    assignedVehicleId: '',
    status: 'Active' as Driver['status'],
  });

  const filtered = drivers.filter((d) => {
    const q = search.toLowerCase();
    const matchQ =
      d.id.toLowerCase().includes(q) ||
      d.name.toLowerCase().includes(q) ||
      d.email.toLowerCase().includes(q);
    const matchS = statusFilter === 'All' || d.status === statusFilter;
    return matchQ && matchS;
  });

  const openAdd = () => {
    setEditing(null);
    setForm({ name: '', email: '', phone: '', licenseNumber: '', assignedVehicleId: '', status: 'Active' });
    setFormOpen(true);
  };

  const openEdit = (d: Driver) => {
    setEditing(d);
    setForm({
      name: d.name,
      email: d.email,
      phone: d.phone,
      licenseNumber: d.licenseNumber,
      assignedVehicleId: d.assignedVehicleId || '',
      status: d.status,
    });
    setFormOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.email.trim()) return;
    if (editing) {
      updateDriver(editing.id, {
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        licenseNumber: form.licenseNumber.trim(),
        assignedVehicleId: form.assignedVehicleId || undefined,
        status: form.status,
      });
    } else {
      addDriver({
        name: form.name.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        licenseNumber: form.licenseNumber.trim(),
        assignedVehicleId: form.assignedVehicleId || undefined,
        status: form.status,
        accountStatus: 'Active',
      });
    }
    setFormOpen(false);
  };

  const getVehicleLabel = (id?: string) => {
    const v = vehicles.find((x) => x.id === id);
    return v ? `${v.id} • ${v.model}` : 'Unassigned';
  };

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-card flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row gap-3 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search driver ID, name, email..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-emerald-500"
            />
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {['All', 'Active', 'On Journey', 'Off Duty'].map((s) => (
              <button
                key={s}
                onClick={() => setStatusFilter(s)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap ${
                  statusFilter === s ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        </div>
        <button
          onClick={openAdd}
          className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 shrink-0"
        >
          <Plus className="w-4 h-4" /> Add Driver
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3.5 px-4">Driver</th>
                <th className="py-3.5 px-4">Contact</th>
                <th className="py-3.5 px-4">Assigned EV</th>
                <th className="py-3.5 px-4">Journeys</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4">Account</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.map((d) => (
                <tr key={d.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="py-3.5 px-4">
                    <div className="font-semibold text-slate-900">{d.name}</div>
                    <div className="text-xs text-slate-500 tabular-nums">{d.id} • {d.licenseNumber}</div>
                  </td>
                  <td className="py-3.5 px-4 text-xs text-slate-600">
                    <div>{d.email}</div>
                    <div className="text-slate-400">{d.phone}</div>
                  </td>
                  <td className="py-3.5 px-4 text-xs font-medium text-slate-800">{getVehicleLabel(d.assignedVehicleId)}</td>
                  <td className="py-3.5 px-4 text-xs font-semibold tabular-nums text-slate-700">{d.totalJourneys}</td>
                  <td className="py-3.5 px-4"><StatusBadge status={d.status} /></td>
                  <td className="py-3.5 px-4"><StatusBadge status={d.accountStatus} /></td>
                  <td className="py-3.5 px-4">
                    <div className="flex items-center justify-end gap-1">
                      <button onClick={() => setViewing(d)} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100" title="View Profile">
                        <Eye className="w-4 h-4" />
                      </button>
                      <button onClick={() => openEdit(d)} className="p-1.5 rounded-lg text-slate-500 hover:bg-emerald-50 hover:text-emerald-700" title="Edit">
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => addToast('Password reset simulated', `Temporary reset sent to ${d.email}`, 'info')}
                        className="p-1.5 rounded-lg text-slate-500 hover:bg-amber-50 hover:text-amber-700"
                        title="Reset Password"
                      >
                        <KeyRound className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() =>
                          updateDriver(d.id, {
                            accountStatus: d.accountStatus === 'Active' ? 'Deactivated' : 'Active',
                          })
                        }
                        className="p-1.5 rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                        title={d.accountStatus === 'Active' ? 'Deactivate' : 'Activate'}
                      >
                        <Power className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={formOpen} onClose={() => setFormOpen(false)} title={editing ? `Edit ${editing.name}` : 'Add Driver'}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <input required placeholder="Full Name *" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-emerald-500" />
            <input required type="email" placeholder="Email *" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-emerald-500" />
            <input placeholder="Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-emerald-500" />
            <input placeholder="License Number" value={form.licenseNumber} onChange={(e) => setForm({ ...form, licenseNumber: e.target.value })} className="px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:border-emerald-500" />
            <select value={form.assignedVehicleId} onChange={(e) => setForm({ ...form, assignedVehicleId: e.target.value })} className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:border-emerald-500">
              <option value="">Unassigned Vehicle</option>
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>{v.id} • {v.model}</option>
              ))}
            </select>
            <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as Driver['status'] })} className="px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:border-emerald-500">
              <option value="Active">Active</option>
              <option value="On Journey">On Journey</option>
              <option value="Off Duty">Off Duty</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button type="button" onClick={() => setFormOpen(false)} className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-100">Cancel</button>
            <button type="submit" className="px-4 py-2 rounded-lg text-sm font-semibold bg-emerald-600 text-white hover:bg-emerald-700">{editing ? 'Save Changes' : 'Add Driver'}</button>
          </div>
        </form>
      </Modal>

      <Modal open={!!viewing} onClose={() => setViewing(null)} title={viewing?.name || ''} subtitle={viewing ? `${viewing.id} • Company ${viewing.companyId}` : ''}>
        {viewing && (
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <StatusBadge status={viewing.status} size="md" />
              <StatusBadge status={viewing.accountStatus} size="md" />
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl border border-slate-200"><p className="text-slate-500">Email</p><p className="font-semibold text-slate-900 mt-0.5 truncate">{viewing.email}</p></div>
              <div className="p-3 rounded-xl border border-slate-200"><p className="text-slate-500">Phone</p><p className="font-semibold text-slate-900 mt-0.5">{viewing.phone}</p></div>
              <div className="p-3 rounded-xl border border-slate-200"><p className="text-slate-500">License</p><p className="font-semibold text-slate-900 mt-0.5">{viewing.licenseNumber}</p></div>
              <div className="p-3 rounded-xl border border-slate-200"><p className="text-slate-500">Assigned EV</p><p className="font-semibold text-slate-900 mt-0.5">{getVehicleLabel(viewing.assignedVehicleId)}</p></div>
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200"><p className="text-emerald-700">Efficiency Score</p><p className="font-bold text-emerald-800 text-base mt-0.5">{viewing.avgEfficiencyScore}/100</p></div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200"><p className="text-slate-500">Total Energy Used</p><p className="font-bold text-slate-900 text-base mt-0.5">{viewing.totalEnergyUsedKwh.toLocaleString()} kWh</p></div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
