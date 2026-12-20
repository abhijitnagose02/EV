import React, { useState } from 'react';
import { Sparkles, CheckCircle2, AlertTriangle, Zap, Route, BatteryCharging, Info } from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from 'recharts';
import { useApp } from '../../context/AppContext';
import { OptimizationResult } from '../../types';
import { StatusBadge } from '../../components/common/StatusBadge';
import { RouteMapPlaceholder } from '../../components/common/RouteMapPlaceholder';

export const OptimizationPage: React.FC = () => {
  const {
    vehicles,
    drivers,
    stations,
    optimizationHistory,
    addOptimizationResult,
    updateOptimizationStatus,
    addToast,
  } = useApp();

  const [selectedVehicleId, setSelectedVehicleId] = useState(vehicles[0]?.id || '');
  const [selectedDriverId, setSelectedDriverId] = useState(drivers[0]?.id || '');
  const [origin, setOrigin] = useState('Bellandur Depot A');
  const [destination, setDestination] = useState('Mysuru Industrial Corridor');
  const [departureTime, setDepartureTime] = useState('2026-12-20 08:30');
  const [distanceKm, setDistanceKm] = useState(148);
  const [running, setRunning] = useState(false);
  const [currentResult, setCurrentResult] = useState<OptimizationResult | null>(optimizationHistory[0] || null);

  const selectedVehicle = vehicles.find((v) => v.id === selectedVehicleId);

  const handleRun = () => {
    setRunning(true);
    setTimeout(() => {
      const cap = selectedVehicle?.batteryCapacityKwh || 100;
      const eff = selectedVehicle?.efficiencyKwhPerKm || 0.28;
      const soc = selectedVehicle?.currentBatteryPct || 85;
      const origDist = Number(distanceKm) || 140;
      const optDist = Math.max(10, Math.round(origDist * 0.91));
      const origEnergy = Number((origDist * eff * 1.12).toFixed(1));
      const predEnergy = Number((optDist * eff * 0.96).toFixed(1));
      const savedPct = Number((((origEnergy - predEnergy) / origEnergy) * 100).toFixed(1));
      const arrivalSoc = Math.max(15, Math.round(soc - (predEnergy / cap) * 100));
      const bestStation = stations.find((s) => s.availability === 'Available') || stations[0];
      const origCost = Math.round(origEnergy * 15.8);
      const optCost = Math.round(predEnergy * (bestStation?.costPerKwh || 11.2));

      const result: OptimizationResult = {
        id: `OPT-${902 + optimizationHistory.length}`,
        generatedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
        vehicleId: selectedVehicleId,
        driverId: selectedDriverId,
        origin,
        destination,
        departureTime,
        originalDistanceKm: origDist,
        optimizedDistanceKm: optDist,
        originalEnergyKwh: origEnergy,
        predictedEnergyKwh: predEnergy,
        expectedArrivalBatteryPct: arrivalSoc,
        recommendedStationId: bestStation?.id || 'CS-01',
        recommendedStationName: bestStation?.name || 'Bellandur Depot Fast Hub',
        estimatedChargingMin: Math.round(Math.max(15, (predEnergy / 90) * 60)),
        originalChargingCost: origCost,
        estimatedChargingCost: optCost,
        energySavedPct: savedPct,
        status: 'Pending Review',
      };

      addOptimizationResult(result);
      setCurrentResult(result);
      setRunning(false);
      addToast('Optimization complete', `Simulated ${savedPct}% energy reduction found.`, 'success');
    }, 650);
  };

  const chartData = currentResult
    ? [
        { metric: 'Distance (km)', Original: currentResult.originalDistanceKm, Optimized: currentResult.optimizedDistanceKm },
        { metric: 'Energy (kWh)', Original: currentResult.originalEnergyKwh, Optimized: currentResult.predictedEnergyKwh },
      ]
    : [];

  return (
    <div className="space-y-6">
      {/* Simulation Disclaimer */}
      <div className="flex items-start gap-3 p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900">
        <Info className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
        <div className="text-xs leading-relaxed">
          <span className="font-bold">Simulated Frontend Optimization Engine:</span> Results below are deterministic frontend simulations calculated from mock vehicle efficiency and station tariffs. No external ML model or live backend service is connected at this stage.
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Configuration Panel */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-5 shadow-card space-y-4">
          <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-emerald-600" /> Optimization Parameters
          </h3>

          <div className="space-y-3 text-xs">
            <div>
              <label className="font-semibold text-slate-700 mb-1 block">Select EV</label>
              <select value={selectedVehicleId} onChange={(e) => setSelectedVehicleId(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm">
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>{v.id} • {v.model} ({v.currentBatteryPct}%)</option>
                ))}
              </select>
            </div>
            <div>
              <label className="font-semibold text-slate-700 mb-1 block">Select Driver</label>
              <select value={selectedDriverId} onChange={(e) => setSelectedDriverId(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm">
                {drivers.map((d) => (
                  <option key={d.id} value={d.id}>{d.name} ({d.id})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="font-semibold text-slate-700 mb-1 block">Origin</label>
              <input value={origin} onChange={(e) => setOrigin(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
            </div>
            <div>
              <label className="font-semibold text-slate-700 mb-1 block">Destination</label>
              <input value={destination} onChange={(e) => setDestination(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-semibold text-slate-700 mb-1 block">Distance (km)</label>
                <input type="number" value={distanceKm} onChange={(e) => setDistanceKm(Number(e.target.value))} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
              </div>
              <div>
                <label className="font-semibold text-slate-700 mb-1 block">Departure</label>
                <input value={departureTime} onChange={(e) => setDepartureTime(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm" />
              </div>
            </div>
          </div>

          <button
            onClick={handleRun}
            disabled={running}
            className="w-full mt-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-semibold py-2.5 px-4 rounded-xl text-sm flex items-center justify-center gap-2 transition-colors"
          >
            {running ? (
              <>
                <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                Simulating Optimal Plan...
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                Run Optimization
              </>
            )}
          </button>
        </div>

        {/* Result Panel */}
        <div className="lg:col-span-8 space-y-5">
          {currentResult && (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold text-slate-900">Plan {currentResult.id}</h3>
                    <StatusBadge status={currentResult.status} />
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {currentResult.origin} → {currentResult.destination} • {currentResult.vehicleId}
                  </p>
                </div>
                {currentResult.status === 'Pending Review' && (
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => {
                        updateOptimizationStatus(currentResult.id, 'Overridden');
                        setCurrentResult({ ...currentResult, status: 'Overridden' });
                      }}
                      className="px-3.5 py-2 rounded-xl text-xs font-semibold border border-slate-300 text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5"
                    >
                      <AlertTriangle className="w-3.5 h-3.5" /> Override
                    </button>
                    <button
                      onClick={() => {
                        updateOptimizationStatus(currentResult.id, 'Approved');
                        setCurrentResult({ ...currentResult, status: 'Approved' });
                      }}
                      className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 inline-flex items-center gap-1.5"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Approve Plan
                    </button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200">
                  <p className="text-[11px] font-semibold text-emerald-700">Energy Saved</p>
                  <p className="text-xl font-bold text-emerald-800 tabular-nums mt-0.5">{currentResult.energySavedPct}%</p>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-[11px] font-semibold text-slate-500 flex items-center gap-1"><Route className="w-3 h-3" /> Route Dist.</p>
                  <p className="text-xl font-bold text-slate-900 tabular-nums mt-0.5">{currentResult.optimizedDistanceKm} km</p>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-[11px] font-semibold text-slate-500 flex items-center gap-1"><BatteryCharging className="w-3 h-3" /> Arrival SoC</p>
                  <p className="text-xl font-bold text-slate-900 tabular-nums mt-0.5">{currentResult.expectedArrivalBatteryPct}%</p>
                </div>
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-[11px] font-semibold text-slate-500 flex items-center gap-1"><Zap className="w-3 h-3" /> Est. Cost</p>
                  <p className="text-xl font-bold text-slate-900 tabular-nums mt-0.5">₹{currentResult.estimatedChargingCost}</p>
                </div>
              </div>

              <RouteMapPlaceholder
                origin={currentResult.origin}
                destination={currentResult.destination}
                stationName={currentResult.recommendedStationName}
                distanceKm={currentResult.optimizedDistanceKm}
                compact
              />

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
                <div className="h-48">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                      <XAxis dataKey="metric" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} width={35} />
                      <Tooltip contentStyle={{ borderRadius: 10, border: '1px solid #E2E8F0', fontSize: 12 }} />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Bar dataKey="Original" fill="#94A3B8" radius={[6, 6, 0, 0]} />
                      <Bar dataKey="Optimized" fill="#059669" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <div className="space-y-2.5 text-xs">
                  <div className="flex justify-between p-2.5 rounded-lg bg-slate-50">
                    <span className="text-slate-500">Recommended Station</span>
                    <span className="font-semibold text-slate-900">{currentResult.recommendedStationName}</span>
                  </div>
                  <div className="flex justify-between p-2.5 rounded-lg bg-slate-50">
                    <span className="text-slate-500">Est. Charging Time</span>
                    <span className="font-semibold text-slate-900">{currentResult.estimatedChargingMin} mins</span>
                  </div>
                  <div className="flex justify-between p-2.5 rounded-lg bg-slate-50">
                    <span className="text-slate-500">Charging Cost Delta</span>
                    <span className="font-semibold text-emerald-700">
                      ₹{currentResult.originalChargingCost} → ₹{currentResult.estimatedChargingCost}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
