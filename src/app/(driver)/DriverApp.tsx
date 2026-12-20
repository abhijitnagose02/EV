import React, { useState } from 'react';
import {
  Home,
  Truck,
  Route,
  Zap,
  History,
  User,
  BatteryCharging,
  Play,
  Pause,
  CheckCircle2,
  MapPin,
  LogOut,
  Clock,
  Gauge,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { DriverRoute } from '../../types';
import { Logo } from '../../components/common/Logo';
import { StatusBadge } from '../../components/common/StatusBadge';
import { BatteryBar } from '../../components/common/BatteryBar';
import { RouteMapPlaceholder } from '../../components/common/RouteMapPlaceholder';

export const DriverApp: React.FC = () => {
  const { auth, drivers, vehicles, journeys, stations, company, transitionJourneyStatus, logout } = useApp();
  const [tab, setTab] = useState<DriverRoute>('home');

  const driver = drivers.find((d) => d.id === auth.currentDriverId) || drivers[0];
  const vehicle = vehicles.find((v) => v.id === driver?.assignedVehicleId) || vehicles[0];
  const myJourneys = journeys.filter((j) => j.driverId === driver?.id);
  const currentJourney =
    myJourneys.find((j) => j.status === 'Active' || j.status === 'Paused') ||
    myJourneys.find((j) => j.status === 'Scheduled') ||
    myJourneys[0];
  const completedJourneys = myJourneys.filter((j) => j.status === 'Completed');

  const getStationName = (id?: string) => stations.find((s) => s.id === id)?.name;

  const navItems: { id: DriverRoute; label: string; icon: React.FC<{ className?: string }> }[] = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'vehicle', label: 'Vehicle', icon: Truck },
    { id: 'journey', label: 'Journey', icon: Route },
    { id: 'charging', label: 'Charge', icon: Zap },
    { id: 'history', label: 'History', icon: History },
    { id: 'profile', label: 'Profile', icon: User },
  ];

  return (
    <div className="min-h-screen bg-slate-100 flex justify-center">
      {/* Mobile-first App Frame */}
      <div className="w-full max-w-md min-h-screen bg-slate-50 flex flex-col shadow-xl border-x border-slate-200 relative">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200 px-4 py-3 flex items-center justify-between">
          <Logo variant="dark" size="sm" />
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
              {driver.id}
            </span>
          </div>
        </header>

        {/* Scrollable Screen Body */}
        <main className="flex-1 p-4 pb-24 space-y-4 overflow-y-auto animate-fade-in">
          {tab === 'home' && (
            <>
              <div className="bg-slate-950 text-white rounded-2xl p-5">
                <p className="text-xs text-slate-400">Welcome back,</p>
                <h1 className="text-xl font-bold tracking-tight mt-0.5">{driver.name}</h1>
                <div className="mt-4 pt-4 border-t border-white/10 flex items-center justify-between">
                  <div>
                    <p className="text-[11px] text-slate-400">Assigned EV</p>
                    <p className="text-sm font-semibold">{vehicle.model}</p>
                    <p className="text-[11px] text-emerald-400">{vehicle.registrationNumber}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-2xl font-bold text-emerald-400 tabular-nums">{vehicle.currentBatteryPct}%</p>
                    <p className="text-[11px] text-slate-400">{vehicle.estimatedRangeKm} km range</p>
                  </div>
                </div>
              </div>

              {/* Battery Quick Card */}
              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-card space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                    <BatteryCharging className="w-4 h-4 text-emerald-600" /> Battery Status
                  </span>
                  <StatusBadge status={vehicle.status} />
                </div>
                <BatteryBar percentage={vehicle.currentBatteryPct} height="md" />
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="p-2.5 rounded-xl bg-slate-50">
                    <p className="text-slate-500">Capacity</p>
                    <p className="font-bold text-slate-900">{vehicle.batteryCapacityKwh} kWh</p>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50">
                    <p className="text-slate-500">Est. Range</p>
                    <p className="font-bold text-slate-900">{vehicle.estimatedRangeKm} km</p>
                  </div>
                </div>
              </div>

              {/* Current Journey Preview */}
              {currentJourney && (
                <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-card space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900">Active / Next Journey</span>
                    <StatusBadge status={currentJourney.status} />
                  </div>
                  <p className="text-sm font-semibold text-slate-900">
                    {currentJourney.origin} → {currentJourney.destination}
                  </p>
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" /> {currentJourney.scheduledDeparture}
                    </span>
                    <span className="font-semibold text-slate-700">{currentJourney.distanceKm} km</span>
                  </div>
                  <button
                    onClick={() => setTab('journey')}
                    className="w-full py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition-colors"
                  >
                    Open Journey Controls
                  </button>
                </div>
              )}
            </>
          )}

          {tab === 'vehicle' && (
            <div className="space-y-4">
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card space-y-4">
                <div className="flex items-start justify-between">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">{vehicle.model}</h2>
                    <p className="text-xs text-slate-500">{vehicle.id} • {vehicle.registrationNumber}</p>
                  </div>
                  <StatusBadge status={vehicle.status} />
                </div>

                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-center">
                  <p className="text-xs font-semibold text-emerald-700">Current Battery Level</p>
                  <p className="text-4xl font-bold text-emerald-800 tabular-nums my-1">{vehicle.currentBatteryPct}%</p>
                  <BatteryBar percentage={vehicle.currentBatteryPct} showLabel={false} height="md" />
                  <p className="text-xs text-emerald-700 mt-2 font-medium">
                    Estimated Range: {vehicle.estimatedRangeKm} km / {vehicle.maxRangeKm} km max
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                    <p className="text-slate-500">Battery Capacity</p>
                    <p className="font-bold text-slate-900 text-sm mt-0.5">{vehicle.batteryCapacityKwh} kWh</p>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                    <p className="text-slate-500">Charging Type</p>
                    <p className="font-bold text-slate-900 text-sm mt-0.5">{vehicle.chargingType} ({vehicle.maxChargingPowerKw} kW)</p>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                    <p className="text-slate-500">Battery Health</p>
                    <p className="font-bold text-emerald-700 text-sm mt-0.5">{vehicle.batteryHealthPct}%</p>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                    <p className="text-slate-500">Efficiency</p>
                    <p className="font-bold text-slate-900 text-sm mt-0.5">{vehicle.efficiencyKwhPerKm} kWh/km</p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {tab === 'journey' && (
            <div className="space-y-4">
              {currentJourney ? (
                <>
                  <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-card space-y-3">
                    <div className="flex items-center justify-between">
                      <h2 className="text-base font-bold text-slate-900">{currentJourney.id}</h2>
                      <StatusBadge status={currentJourney.status} size="md" />
                    </div>
                    <p className="text-sm font-semibold text-slate-800">
                      {currentJourney.origin} → {currentJourney.destination}
                    </p>
                    <RouteMapPlaceholder
                      origin={currentJourney.origin}
                      destination={currentJourney.destination}
                      stationName={getStationName(currentJourney.recommendedStationId)}
                      distanceKm={currentJourney.distanceKm}
                      compact
                    />
                    <div className="grid grid-cols-3 gap-2 text-center text-xs pt-1">
                      <div className="p-2.5 rounded-xl bg-slate-50">
                        <p className="text-slate-500">Distance</p>
                        <p className="font-bold text-slate-900">{currentJourney.distanceKm} km</p>
                      </div>
                      <div className="p-2.5 rounded-xl bg-slate-50">
                        <p className="text-slate-500">Energy Est.</p>
                        <p className="font-bold text-slate-900">{currentJourney.expectedEnergyKwh} kWh</p>
                      </div>
                      <div className="p-2.5 rounded-xl bg-slate-50">
                        <p className="text-slate-500">Arrival SoC</p>
                        <p className="font-bold text-emerald-700">{currentJourney.expectedArrivalBatteryPct}%</p>
                      </div>
                    </div>
                  </div>

                  {/* Journey State Controls */}
                  <div className="grid grid-cols-2 gap-3">
                    {currentJourney.status === 'Scheduled' && (
                      <button
                        onClick={() => transitionJourneyStatus(currentJourney.id, 'Active')}
                        className="col-span-2 py-3 rounded-xl bg-emerald-600 text-white text-sm font-semibold flex items-center justify-center gap-2 shadow-sm hover:bg-emerald-700"
                      >
                        <Play className="w-4 h-4" /> Start Journey
                      </button>
                    )}
                    {currentJourney.status === 'Active' && (
                      <>
                        <button
                          onClick={() => transitionJourneyStatus(currentJourney.id, 'Paused')}
                          className="py-3 rounded-xl bg-amber-500 text-white text-sm font-semibold flex items-center justify-center gap-2 hover:bg-amber-600"
                        >
                          <Pause className="w-4 h-4" /> Pause Journey
                        </button>
                        <button
                          onClick={() => transitionJourneyStatus(currentJourney.id, 'Completed')}
                          className="py-3 rounded-xl bg-emerald-600 text-white text-sm font-semibold flex items-center justify-center gap-2 hover:bg-emerald-700"
                        >
                          <CheckCircle2 className="w-4 h-4" /> Complete
                        </button>
                      </>
                    )}
                    {currentJourney.status === 'Paused' && (
                      <>
                        <button
                          onClick={() => transitionJourneyStatus(currentJourney.id, 'Active')}
                          className="py-3 rounded-xl bg-sky-600 text-white text-sm font-semibold flex items-center justify-center gap-2 hover:bg-sky-700"
                        >
                          <Play className="w-4 h-4" /> Resume Journey
                        </button>
                        <button
                          onClick={() => transitionJourneyStatus(currentJourney.id, 'Completed')}
                          className="py-3 rounded-xl bg-emerald-600 text-white text-sm font-semibold flex items-center justify-center gap-2 hover:bg-emerald-700"
                        >
                          <CheckCircle2 className="w-4 h-4" /> Complete
                        </button>
                      </>
                    )}
                    {currentJourney.status === 'Completed' && (
                      <div className="col-span-2 p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-center text-xs font-semibold text-emerald-800">
                        Journey completed. Check History tab for energy summary.
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
                  No journeys assigned to you yet.
                </div>
              )}
            </div>
          )}

          {tab === 'charging' && (
            <div className="space-y-3">
              <h2 className="text-base font-bold text-slate-900 px-1">Recommended Stations</h2>
              {stations.map((s) => (
                <div key={s.id} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-card space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">{s.name}</h3>
                      <p className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                        <MapPin className="w-3 h-3" /> {s.distanceFromCenterKm} km away • {s.ownerType}
                      </p>
                    </div>
                    <StatusBadge status={s.availability} />
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center text-xs">
                    <div className="bg-slate-50 rounded-lg p-2">
                      <p className="text-slate-500 text-[10px]">Power</p>
                      <p className="font-bold text-slate-900">{s.maxPowerKw} kW</p>
                    </div>
                    <div className="bg-slate-50 rounded-lg p-2">
                      <p className="text-slate-500 text-[10px]">Ports</p>
                      <p className="font-bold text-slate-900">{s.availableConnectors}/{s.totalConnectors}</p>
                    </div>
                    <div className="bg-slate-50 rounded-lg p-2">
                      <p className="text-slate-500 text-[10px]">Cost</p>
                      <p className="font-bold text-emerald-700">₹{s.costPerKwh}/kWh</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {tab === 'history' && (
            <div className="space-y-3">
              <h2 className="text-base font-bold text-slate-900 px-1">Completed Journeys</h2>
              {completedJourneys.length > 0 ? (
                completedJourneys.map((j) => (
                  <div key={j.id} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-card space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-900">{j.id}</span>
                      <StatusBadge status={j.status} />
                    </div>
                    <p className="text-sm font-semibold text-slate-800">{j.origin} → {j.destination}</p>
                    <div className="grid grid-cols-3 gap-2 text-xs pt-1 text-center">
                      <div className="bg-slate-50 rounded-lg p-2">
                        <p className="text-slate-500 text-[10px]">Distance</p>
                        <p className="font-bold text-slate-900">{j.distanceKm} km</p>
                      </div>
                      <div className="bg-slate-50 rounded-lg p-2">
                        <p className="text-slate-500 text-[10px]">Energy</p>
                        <p className="font-bold text-slate-900">{j.actualEnergyKwh ?? j.expectedEnergyKwh} kWh</p>
                      </div>
                      <div className="bg-slate-50 rounded-lg p-2">
                        <p className="text-slate-500 text-[10px]">Battery</p>
                        <p className="font-bold text-emerald-700">{j.initialBatteryPct}% → {j.finalBatteryPct ?? j.expectedArrivalBatteryPct}%</p>
                      </div>
                    </div>
                  </div>
                ))
              ) : (
                <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
                  No completed journeys yet.
                </div>
              )}
            </div>
          )}

          {tab === 'profile' && (
            <div className="space-y-4">
              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-card text-center">
                <div className="w-16 h-16 mx-auto rounded-full bg-emerald-600 text-white text-xl font-bold flex items-center justify-center">
                  {driver.name.split(' ').map((n) => n[0]).join('').slice(0, 2).toUpperCase()}
                </div>
                <h2 className="text-lg font-bold text-slate-900 mt-3">{driver.name}</h2>
                <p className="text-xs text-slate-500">{driver.email}</p>
                <div className="mt-4 space-y-2 text-left text-xs">
                  <div className="flex justify-between p-2.5 rounded-xl bg-slate-50"><span className="text-slate-500">Driver ID</span><span className="font-bold text-slate-900">{driver.id}</span></div>
                  <div className="flex justify-between p-2.5 rounded-xl bg-slate-50"><span className="text-slate-500">Company ID</span><span className="font-bold text-slate-900">{company.companyId}</span></div>
                  <div className="flex justify-between p-2.5 rounded-xl bg-slate-50"><span className="text-slate-500">Assigned EV</span><span className="font-bold text-slate-900">{vehicle.id} • {vehicle.model}</span></div>
                  <div className="flex justify-between p-2.5 rounded-xl bg-slate-50"><span className="text-slate-500">Efficiency Score</span><span className="font-bold text-emerald-700 inline-flex items-center gap-1"><Gauge className="w-3.5 h-3.5" />{driver.avgEfficiencyScore}/100</span></div>
                </div>
              </div>
              <button
                onClick={logout}
                className="w-full py-3 rounded-xl bg-rose-50 text-rose-600 font-semibold text-sm flex items-center justify-center gap-2 border border-rose-200 hover:bg-rose-100"
              >
                <LogOut className="w-4 h-4" /> Sign Out
              </button>
            </div>
          )}
        </main>

        {/* Bottom Mobile Navigation Bar */}
        <nav className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md bg-white border-t border-slate-200 px-2 py-2 flex items-center justify-around z-40">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`flex flex-col items-center gap-1 px-2 py-1 rounded-xl transition-colors ${
                  active ? 'text-emerald-600' : 'text-slate-400 hover:text-slate-600'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-semibold">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
};
