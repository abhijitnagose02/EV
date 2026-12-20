import React, { useState } from 'react';
import { Plus, Eye, ArrowRight, Battery, Clock } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { Journey, JourneyStatus } from '../../types';
import { StatusBadge } from '../../components/common/StatusBadge';
import { Modal } from '../../components/common/Modal';
import { RouteMapPlaceholder } from '../../components/common/RouteMapPlaceholder';

export const JourneysPage: React.FC = () => {
  const { journeys, vehicles, drivers, stations, addJourney, transitionJourneyStatus } = useApp();
  const [filter, setFilter] = useState<'All' | JourneyStatus>('All');
  const [createOpen, setCreateOpen] = useState(false);
  const [viewing, setViewing] = useState<Journey | null>(null);

  const [form, setForm] = useState({
    vehicleId: vehicles[0]?.id || '',
    driverId: drivers[0]?.id || '',
    origin: 'Bellandur Depot A',
    destination: 'Mysuru Industrial Corridor',
    scheduledDeparture: '2026-12-21 09:00',
    distanceKm: '135',
    recommendedStationId: stations[0]?.id || '',
  });

  const filtered = journeys.filter((j) => filter === 'All' || j.status === filter);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const v = vehicles.find((x) => x.id === form.vehicleId);
    const dist = Number(form.distanceKm) || 100;
    const eff = v?.efficiencyKwhPerKm || 0.28;
    const cap = v?.batteryCapacityKwh || 100;
    const initPct = v?.currentBatteryPct || 85;
    const energy = Number((dist * eff).toFixed(1));
    const arrivalPct = Math.max(8, Math.round(initPct - (energy / cap) * 100));

    addJourney({
      vehicleId: form.vehicleId,
      driverId: form.driverId,
      origin: form.origin.trim(),
      destination: form.destination.trim(),
      scheduledDeparture: form.scheduledDeparture,
      expectedArrival: form.scheduledDeparture.replace(/\d{2}:\d{2}/, '12:00'),
      distanceKm: dist,
      initialBatteryPct: initPct,
      expectedEnergyKwh: energy,
      expectedArrivalBatteryPct: arrivalPct,
      status: 'Scheduled',
      estimatedDurationMin: Math.round(dist * 1.25),
      recommendedStationId: form.recommendedStationId || undefined,
    });
    setCreateOpen(false);
  };

  const getDriverName = (id: string) => drivers.find((d) => d.id === id)?.name || id;
  const getStationName = (id?: string) => stations.find((s) => s.id === id)?.name;

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-card flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {(['All', 'Scheduled', 'Active', 'Paused', 'Completed'] as const).map((s) => (
            <button
              key={s}
              onClick={() => setFilter(s)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap ${
                filter === s ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {s}
            </button>
          ))}
        </div>
        <button
          onClick={() => setCreateOpen(true)}
          className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 shrink-0"
        >
          <Plus className="w-4 h-4" /> Schedule Journey
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3.5 px-4">Journey</th>
                <th className="py-3.5 px-4">Route</th>
                <th className="py-3.5 px-4">Assigned</th>
                <th className="py-3.5 px-4">Battery Plan</th>
                <th className="py-3.5 px-4">Energy</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filtered.map((j) => (
                <tr key={j.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="py-3.5 px-4">
                    <div className="font-semibold text-slate-900">{j.id}</div>
                    <div className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                      <Clock className="w-3 h-3" /> {j.scheduledDeparture}
                    </div>
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                      {j.origin} <ArrowRight className="w-3 h-3 text-slate-400" /> {j.destination}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{j.distanceKm} km • ~{j.estimatedDurationMin} min</div>
                  </td>
                  <td className="py-3.5 px-4 text-xs">
                    <div className="font-semibold text-slate-800">{j.vehicleId}</div>
                    <div className="text-slate-500">{getDriverName(j.driverId)}</div>
                  </td>
                  <td className="py-3.5 px-4 text-xs tabular-nums">
                    <span className="font-semibold text-emerald-700">{j.initialBatteryPct}%</span>
                    <span className="mx-1 text-slate-400">→</span>
                    <span className="font-semibold text-slate-700">{j.finalBatteryPct ?? j.expectedArrivalBatteryPct}%</span>
                  </td>
                  <td className="py-3.5 px-4 text-xs tabular-nums">
                    <div className="font-semibold text-slate-900">{j.actualEnergyKwh ?? j.expectedEnergyKwh} kWh</div>
                    <div className="text-[11px] text-slate-500">{j.actualEnergyKwh ? 'Actual' : 'Predicted'}</div>
                  </td>
                  <td className="py-3.5 px-4"><StatusBadge status={j.status} /></td>
                  <td className="py-3.5 px-4 text-right">
                    <button
                      onClick={() => setViewing(j)}
                      className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                      title="View Route & Details"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Journey Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Schedule EV Journey">
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="text-xs font-semibold text-slate-700 mb-1 block">Assign EV</label>
              <select value={form.vehicleId} onChange={(e) => setForm({ ...form, vehicleId: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white">
                {vehicles.map((v) => <option key={v.id} value={v.id}>{v.id} • {v.model} ({v.currentBatteryPct}%)</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700 mb-1 block">Assign Driver</label>
              <select value={form.driverId} onChange={(e) => setForm({ ...form, driverId: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm bg-white">
                {drivers.map((d) => <option key={d.id} value={d.id}>{d.name} ({d.id})</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700 mb-1 block">Starting Location</label>
              <input required value={form.origin} onChange={(e) => setForm({ ...form, origin: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700 mb-1 block">Destination</label>
              <input required value={form.destination} onChange={(e) => setForm({ ...form, destination: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700 mb-1 block">Scheduled Departure</label>
              <input value={form.scheduledDeparture} onChange={(e) => setForm({ ...form, scheduledDeparture: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700 mb-1 block">Distance (km)</label>
              <input type="number" value={form.distanceKm} onChange={(e) => setForm({ ...form, distanceKm: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm" />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
            <button type="button" onClick={() => setCreateOpen(false)} className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-100">Cancel</button>
            <button type="submit" className="px-4 py-2 rounded-lg text-sm font-semibold bg-emerald-600 text-white hover:bg-emerald-700">Schedule Journey</button>
          </div>
        </form>
      </Modal>

      {/* View Journey Modal */}
      <Modal open={!!viewing} onClose={() => setViewing(null)} title={viewing ? `${viewing.id} • ${viewing.origin} → ${viewing.destination}` : ''} maxWidth="max-w-2xl">
        {viewing && (
          <div className="space-y-4">
            <RouteMapPlaceholder
              origin={viewing.origin}
              destination={viewing.destination}
              stationName={getStationName(viewing.recommendedStationId)}
              distanceKm={viewing.distanceKm}
            />
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200"><p className="text-slate-500">Status</p><div className="mt-1"><StatusBadge status={viewing.status} /></div></div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200"><p className="text-slate-500">Energy Est.</p><p className="font-bold text-slate-900 mt-1">{viewing.expectedEnergyKwh} kWh</p></div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200"><p className="text-slate-500">Initial SoC</p><p className="font-bold text-emerald-700 mt-1 flex items-center gap-1"><Battery className="w-3.5 h-3.5" />{viewing.initialBatteryPct}%</p></div>
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200"><p className="text-slate-500">Arrival SoC</p><p className="font-bold text-slate-900 mt-1">{viewing.finalBatteryPct ?? viewing.expectedArrivalBatteryPct}%</p></div>
            </div>
            {viewing.status !== 'Completed' && (
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                {viewing.status === 'Scheduled' && (
                  <button
                    onClick={() => {
                      transitionJourneyStatus(viewing.id, 'Active');
                      setViewing(null);
                    }}
                    className="px-4 py-2 rounded-lg text-xs font-semibold bg-sky-600 text-white hover:bg-sky-700"
                  >
                    Mark Active
                  </button>
                )}
                <button
                  onClick={() => {
                    transitionJourneyStatus(viewing.id, 'Completed');
                    setViewing(null);
                  }}
                  className="px-4 py-2 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700"
                >
                  Mark Completed
                </button>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
};
