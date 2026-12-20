import React, { useState } from 'react';
import { Bell, Lock, LogOut } from 'lucide-react';
import { useApp } from '../../context/AppContext';

export const SettingsPage: React.FC = () => {
  const { logout, addToast } = useApp();
  const [notif, setNotif] = useState({ lowBattery: true, journeyUpdates: true, chargingAlerts: true, weeklyReport: false });
  const [pw, setPw] = useState({ current: '', next: '', confirm: '' });

  const handlePw = (e: React.FormEvent) => {
    e.preventDefault();
    if (pw.next.length < 6 || pw.next !== pw.confirm) {
      addToast('Validation error', 'New password must be at least 6 characters and match.', 'error');
      return;
    }
    setPw({ current: '', next: '', confirm: '' });
    addToast('Password updated', 'Password change simulated successfully.', 'success');
  };

  return (
    <div className="max-w-3xl space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-card space-y-4">
        <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
          <Bell className="w-4 h-4 text-emerald-600" /> Notification Preferences
        </h3>
        {[
          { key: 'lowBattery', label: 'Low Battery Alerts', desc: 'Notify when any EV drops below 25% SoC' },
          { key: 'journeyUpdates', label: 'Journey Status Updates', desc: 'Alerts when drivers start, pause, or complete journeys' },
          { key: 'chargingAlerts', label: 'Charging Station Status', desc: 'Notify when depot chargers become full or offline' },
          { key: 'weeklyReport', label: 'Weekly Energy Summary', desc: 'Receive a simulated energy report every Monday' },
        ].map((item) => (
          <div key={item.key} className="flex items-center justify-between gap-4 py-2 border-b border-slate-100 last:border-0">
            <div>
              <p className="text-sm font-medium text-slate-900">{item.label}</p>
              <p className="text-xs text-slate-500">{item.desc}</p>
            </div>
            <input
              type="checkbox"
              checked={notif[item.key as keyof typeof notif]}
              onChange={(e) => setNotif({ ...notif, [item.key]: e.target.checked })}
              className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
            />
          </div>
        ))}
      </div>

      <form onSubmit={handlePw} className="bg-white rounded-2xl border border-slate-200 p-6 shadow-card space-y-4">
        <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
          <Lock className="w-4 h-4 text-emerald-600" /> Change Password
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input type="password" placeholder="Current Password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          <input type="password" placeholder="New Password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-300 text-sm" />
          <input type="password" placeholder="Confirm Password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} className="px-3 py-2 rounded-xl border border-slate-300 text-sm" />
        </div>
        <button type="submit" className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-xl text-sm font-semibold">
          Update Password
        </button>
      </form>

      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card flex items-center justify-between">
        <div>
          <p className="text-sm font-bold text-slate-900">Sign out of VoltFleet</p>
          <p className="text-xs text-slate-500">Return to the authentication screen</p>
        </div>
        <button
          onClick={logout}
          className="px-4 py-2 rounded-xl text-sm font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 inline-flex items-center gap-2"
        >
          <LogOut className="w-4 h-4" /> Logout
        </button>
      </div>
    </div>
  );
};
