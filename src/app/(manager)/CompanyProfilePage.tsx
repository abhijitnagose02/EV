import React, { useState } from 'react';
import { Building2, Save, Copy, Check } from 'lucide-react';
import { useApp } from '../../context/AppContext';

export const CompanyProfilePage: React.FC = () => {
  const { company, updateCompany, addToast } = useApp();
  const [form, setForm] = useState(company);
  const [copied, setCopied] = useState(false);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateCompany(form);
  };

  const copyId = () => {
    navigator.clipboard?.writeText(company.companyId);
    setCopied(true);
    addToast('Copied', `${company.companyId} copied to clipboard`, 'info');
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="max-w-4xl space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <Building2 className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900">{company.name}</h2>
            <p className="text-xs text-slate-500">{company.type}</p>
          </div>
        </div>
        <button
          onClick={copyId}
          className="px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold inline-flex items-center gap-2 self-start"
        >
          <span>ID: {company.companyId}</span>
          {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
        </button>
      </div>

      <form onSubmit={handleSave} className="bg-white rounded-2xl border border-slate-200 p-6 shadow-card space-y-5">
        <h3 className="text-sm font-bold text-slate-900">Organization & Manager Details</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div>
            <label className="text-xs font-semibold text-slate-600 block mb-1">Company Name</label>
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300" />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600 block mb-1">Company Email</label>
            <input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300" />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600 block mb-1">Contact Phone</label>
            <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300" />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600 block mb-1">Fleet Size</label>
            <input type="number" value={form.fleetSize} onChange={(e) => setForm({ ...form, fleetSize: Number(e.target.value) })} className="w-full px-3 py-2 rounded-xl border border-slate-300" />
          </div>
          <div className="sm:col-span-2">
            <label className="text-xs font-semibold text-slate-600 block mb-1">Address</label>
            <input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300" />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600 block mb-1">City</label>
            <input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300" />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600 block mb-1">State & PIN</label>
            <input value={`${form.state} - ${form.pinCode}`} readOnly className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-slate-600" />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600 block mb-1">Manager Name</label>
            <input value={form.managerName} onChange={(e) => setForm({ ...form, managerName: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300" />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600 block mb-1">Manager Email</label>
            <input value={form.managerEmail} onChange={(e) => setForm({ ...form, managerEmail: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-slate-300" />
          </div>
        </div>
        <div className="flex justify-end pt-2 border-t border-slate-100">
          <button type="submit" className="bg-emerald-600 hover:bg-emerald-700 text-white px-5 py-2.5 rounded-xl text-sm font-semibold inline-flex items-center gap-2">
            <Save className="w-4 h-4" /> Save Changes
          </button>
        </div>
      </form>
    </div>
  );
};
