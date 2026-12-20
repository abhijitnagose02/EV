import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';
import {
  UserRole,
  CompanyInfo,
  Vehicle,
  Driver,
  Journey,
  ChargingStation,
  OptimizationResult,
  ToastMessage,
  JourneyStatus,
  Delivery,
  DeliveryStatus,
  MaintenanceRecord,
  ExpenseRecord,
  AppNotification,
  ChargingSession,
  PDVRPOrder,
  DepotGridState,
  StressProfileId,
  OfflineDriverEvent,
  OverrideAuditEntry,
  SubscriptionPlanOption,
  SubscriptionPlanId,
  ManagerSubscriptionState,
} from '../types';
import {
  INITIAL_COMPANY,
  INITIAL_VEHICLES,
  INITIAL_DRIVERS,
  INITIAL_JOURNEYS,
  INITIAL_STATIONS,
  INITIAL_OPTIMIZATION_HISTORY,
  INITIAL_DELIVERIES,
  INITIAL_MAINTENANCE,
  INITIAL_EXPENSES,
  INITIAL_NOTIFICATIONS,
  INITIAL_CHARGING_SESSIONS,
  INITIAL_ORDERS,
  SURGE_URGENT_ORDERS,
  INITIAL_DEPOT_GRID,
  PLACE_LATLNG,
} from '../services/mock/mockData';
import { evaluateTelemetrySanity } from '../utils/smartEvEngine';
import {
  buildParcelRecords,
  ImportedEvInput,
  ImportedParcelInput,
} from '../utils/excelImport';
import {
  allocateVehicleByLocation,
  buildCompleteTripPlans,
  computeNagpurDistanceKm,
  getLocationCoords,
  getVehicleBusyInfo,
  LocationAllocationOutcome,
  recalculateEditedTripPlan,
  VehicleTripPlan,
} from '../utils/fleetRecommendations';
import {
  buildEstimatedNagpurTraffic,
  congestionColor,
  fetchNagpurHighTrafficAreas,
  fetchTomTomRouteAndTraffic,
  getDefaultTomTomApiKey,
  getVehicleMaxCruiseSpeedKmh,
  HighTrafficArea,
  RouteTrafficOverlay,
  TomTomTrafficSnapshot,
} from '../services/tomtomTraffic';

const NAGPUR_TRAFFIC_HUB_NAMES = [
  'Sitabuldi Zero Mile',
  'Itwari Market Hub',
  'Dharampeth Hub',
  'Manish Nagar',
  'Hingna MIDC Hub',
  'Kamptee Road Hub',
  'Pardi Ring Road',
  'Sadar Bazar',
  'MIHAN Central Depot',
  'Butibori MIDC',
];

export const SUBSCRIPTION_PLANS: SubscriptionPlanOption[] = [
  {
    id: 'monthly_1',
    name: 'Monthly Plan',
    durationMonths: 1,
    priceUsd: 10,
    effectiveMonthlyUsd: 10,
    features: [
      'Up to 15 commercial EVs',
      'Live Nagpur fleet map & colored charging stations',
      'Battery drop & destination ETA predictor',
    ],
  },
  {
    id: 'quarterly_3',
    name: 'Quarterly Plan',
    durationMonths: 3,
    priceUsd: 25,
    effectiveMonthlyUsd: 8.33,
    savingsLabel: 'Save $5 (17% off)',
    badge: 'Popular',
    features: [
      'Everything in Monthly Plan',
      'TomTom real-time traffic ETA routing',
      'Manual trip editing + AI dispatch',
    ],
  },
  {
    id: 'semiannual_6',
    name: '6-Month Fleet Plan',
    durationMonths: 6,
    priceUsd: 45,
    effectiveMonthlyUsd: 7.5,
    savingsLabel: 'Save $15 (25% off)',
    features: [
      'Up to 50 EVs & unlimited drivers',
      'Priority fleet optimization & alerts',
      'Full energy & OpEx reports',
    ],
  },
  {
    id: 'annual_12',
    name: 'Annual Pro Plan',
    durationMonths: 12,
    priceUsd: 80,
    effectiveMonthlyUsd: 6.67,
    savingsLabel: 'Save $40 (33% off)',
    badge: 'Best Value',
    features: [
      'Unlimited EVs & charging hubs',
      'Full TomTom live traffic & AI optimization',
      'Dedicated multi-depot onboarding',
    ],
  },
];
import {
  mlApi,
  getDefaultMlServerUrl,
  MlHealthResponse,
  MlCompareResponse,
  MlPlanResponse,
  MlLiveState,
  MlDriverLiveView,
  MlFeedbackSummary,
  MlFleetPredictPayload,
  MlOrderPrediction,
} from '../services/mlApi';

function parseClockToSimMin(hhmm?: string, fallback = 60): number {
  if (!hhmm) return fallback;
  const m = hhmm.match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return fallback;
  const mins = Number(m[1]) * 60 + Number(m[2]);
  return Math.max(0, Math.min(900, mins - 360));
}

function resolveStationIdFromMlCharger(
  stations: ChargingStation[],
  chargerId?: string | null,
  chargerName?: string | null
): string | undefined {
  if (!chargerId && !chargerName) return undefined;
  if (chargerName) {
    const lower = chargerName.toLowerCase();
    const byName = stations.find(
      (s) =>
        s.name.toLowerCase().includes(lower) ||
        s.location.toLowerCase().includes(lower) ||
        lower.includes(s.name.split(' ')[0].toLowerCase())
    );
    if (byName) return byName.id;
  }
  const num = Number(String(chargerId || '').replace(/\D/g, ''));
  if (num >= 1 && stations[num - 1]) return stations[num - 1].id;
  return stations[0]?.id;
}

export function toMlVanId(appVehicleId?: string): string {
  if (!appVehicleId) return 'V01';
  const m = appVehicleId.match(/^EV-1(\d{2})$/i);
  if (m) return `V${m[1]}`;
  if (/^V\d+$/i.test(appVehicleId)) return appVehicleId.toUpperCase();
  return 'V01';
}

interface AuthState {
  isAuthenticated: boolean;
  role: UserRole | null;
  currentDriverId: string | null;
}

interface AppContextValue {
  auth: AuthState;
  loginManager: (email: string, password: string) => boolean;
  loginDriver: (companyId: string, driverId: string, password: string) => { ok: boolean; error?: string };
  registerCompany: (info: Omit<CompanyInfo, 'companyId'>) => string;
  logout: () => void;

  company: CompanyInfo;
  updateCompany: (updates: Partial<CompanyInfo>) => void;

  vehicles: Vehicle[];
  addVehicle: (v: Omit<Vehicle, 'id'>) => void;
  updateVehicle: (id: string, updates: Partial<Vehicle>) => void;
  deleteVehicle: (id: string) => void;

  drivers: Driver[];
  addDriver: (d: Omit<Driver, 'id' | 'companyId' | 'totalJourneys' | 'totalEnergyUsedKwh' | 'joinedDate' | 'avgEfficiencyScore'>) => Driver;
  updateDriver: (id: string, updates: Partial<Driver>) => void;
  completePasswordChange: (driverId: string, newPassword: string) => void;

  journeys: Journey[];
  addJourney: (j: Omit<Journey, 'id'>) => void;
  updateJourney: (id: string, updates: Partial<Journey>) => void;
  transitionJourneyStatus: (id: string, status: JourneyStatus) => void;

  stations: ChargingStation[];
  addStation: (s: Omit<ChargingStation, 'id'>) => void;
  updateStation: (id: string, updates: Partial<ChargingStation>) => void;

  optimizationHistory: OptimizationResult[];
  addOptimizationResult: (r: OptimizationResult) => void;
  updateOptimizationStatus: (id: string, status: OptimizationResult['status']) => void;

  toasts: ToastMessage[];
  addToast: (title: string, description?: string, type?: ToastMessage['type']) => void;
  dismissToast: (id: string) => void;

  deliveries: Delivery[];
  addDelivery: (d: Omit<Delivery, 'id'>) => void;
  updateDeliveryStatus: (id: string, status: DeliveryStatus, notes?: string, proofCaptured?: boolean) => void;

  maintenanceRecords: MaintenanceRecord[];
  addMaintenanceRecord: (m: Omit<MaintenanceRecord, 'id'>) => void;
  completeMaintenance: (id: string) => void;

  expenses: ExpenseRecord[];
  addExpense: (e: Omit<ExpenseRecord, 'id'>) => void;

  notifications: AppNotification[];
  markNotificationRead: (id: string) => void;
  clearNotifications: () => void;

  chargingSessions: ChargingSession[];
  startChargingSession: (vehicleId: string, driverId: string, stationId: string) => void;
  endChargingSession: (id: string) => void;

  orders: PDVRPOrder[];
  depotGrid: DepotGridState;
  toggleDepotDerate: () => void;
  activeStressTest: StressProfileId;
  setStressProfile: (profile: StressProfileId) => void;
  injectUrgentSurge: () => void;
  overrideAuditLogs: OverrideAuditEntry[];
  recordOptimizationDecision: (runId: string, decision: 'Approved' | 'Overridden', reason?: string) => void;

  isOfflineMode: boolean;
  setIsOfflineMode: (val: boolean) => void;
  offlineQueue: OfflineDriverEvent[];
  submitDriverTelemetry: (vehicleId: string, driverId: string, reportedSocPct: number, elapsedMin?: number) => void;
  syncOfflineQueue: () => void;

  // ML Backend (voltfleet/ML FastAPI) Integration
  mlServerUrl: string;
  setMlServerUrl: (url: string) => void;
  mlStatus: 'idle' | 'checking' | 'connected' | 'offline';
  mlLoading: boolean;
  mlError: string | null;
  mlHealth: MlHealthResponse | null;
  mlScenarioId: string | null;
  mlPlan: MlPlanResponse | null;
  mlOrderPredictions: Record<string, MlOrderPrediction>;
  mlCompare: MlCompareResponse | null;
  mlSessionId: string | null;
  mlSessionPolicy: string | null;
  mlLiveState: MlLiveState | null;
  mlFeedback: MlFeedbackSummary | null;
  checkMlHealth: (overrideUrl?: string) => Promise<MlHealthResponse | null>;
  syncSyntheticDataToMl: (seed?: number) => Promise<boolean>;
  modifyMlAssignment: (jobId: string, newVanId: string) => Promise<void>;
  approveAndDispatchMlPlan: () => Promise<void>;
  startMlLiveSession: (policy?: string, seed?: number) => Promise<string | null>;
  stepMlLiveSession: (dtMin?: number) => Promise<void>;
  triggerMlDisruption: (
    type: 'breakdown' | 'charger_outage' | 'traffic' | 'road_closure' | 'urgent_job',
    targetId?: string
  ) => Promise<void>;
  injectMlLiveOrder: () => Promise<void>;
  learnFromMlFeedback: () => Promise<void>;
  fetchDriverMlView: (appVehicleId?: string) => Promise<MlDriverLiveView | null>;
  stopMlLiveSession: () => void;

  // Vehicle Focus & Editable Real-World Trip Plans
  focusedVehicleId: string | 'ALL';
  setFocusedVehicleId: (id: string | 'ALL') => void;
  tripPlans: VehicleTripPlan[];
  refreshTripPlans: () => void;
  updateTripPlanManually: (vehicleId: string, updatedPlan: VehicleTripPlan) => Promise<void>;
  allocateAndScheduleOrder: (params: {
    pickupLocation: string;
    dropLocation: string;
    payloadKg: number;
    requiresReefer?: boolean;
  }) => LocationAllocationOutcome;
  importBulkExcelData: (params: {
    evs?: ImportedEvInput[];
    parcels?: ImportedParcelInput[];
    autoAllocateParcels?: boolean;
  }) => {
    addedEvs: number;
    addedParcels: number;
    assignedParcels: number;
    busyParcels: number;
    summaryLines: string[];
  };

  // Manager Order Queue -> Optimize Accept / Reject / Edit + ML Sync
  createPendingOrder: (params: {
    customerName: string;
    pickupLocation: string;
    dropLocation: string;
    weightKg: number;
    packageDetails: string;
    priority: Delivery['priority'];
    requiresReefer?: boolean;
  }) => string;
  excludedOrderVehicles: Record<string, string[]>;
  acceptOrderAllocation: (params: {
    orderId: string;
    vehicleId: string;
    driverId?: string;
    stationId?: string;
    queuedAfterFirstDelivery?: boolean;
    firstDeliveryMin?: number;
  }) => Promise<void>;
  rejectOrderAllocation: (orderId: string, rejectedVehicleId?: string) => Promise<void>;

  // TomTom Live Traffic & Delivery ETA Estimation
  tomtomApiKey: string;
  setTomtomApiKey: (key: string) => void;
  liveTraffic: TomTomTrafficSnapshot;
  trafficLoading: boolean;
  showTrafficOnMap: boolean;
  setShowTrafficOnMap: (val: boolean) => void;
  routeTrafficOverlays: RouteTrafficOverlay[];
  trafficZones: HighTrafficArea[];
  loadDeliveryRoutesTraffic: () => Promise<RouteTrafficOverlay[]>;
  refreshLiveTrafficForRoute: (
    originName?: string,
    destName?: string,
    vehicleId?: string,
    silent?: boolean
  ) => Promise<TomTomTrafficSnapshot>;

  // Manager Subscription Plan & Billing
  subscription: ManagerSubscriptionState;
  subscribeToPlan: (planId: SubscriptionPlanId, paymentMethod?: string) => void;
  toggleSubscriptionAutoRenew: () => void;
  cancelSubscription: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [auth, setAuth] = useState<AuthState>({
    isAuthenticated: false,
    role: null,
    currentDriverId: null,
  });

  const [company, setCompany] = useState<CompanyInfo>(INITIAL_COMPANY);
  const [vehicles, setVehicles] = useState<Vehicle[]>(INITIAL_VEHICLES);
  const [drivers, setDrivers] = useState<Driver[]>(INITIAL_DRIVERS);
  const [journeys, setJourneys] = useState<Journey[]>(INITIAL_JOURNEYS);
  const [stations, setStations] = useState<ChargingStation[]>(INITIAL_STATIONS);
  const [optimizationHistory, setOptimizationHistory] = useState<OptimizationResult[]>(INITIAL_OPTIMIZATION_HISTORY);
  const [deliveries, setDeliveries] = useState<Delivery[]>(INITIAL_DELIVERIES);
  const [maintenanceRecords, setMaintenanceRecords] = useState<MaintenanceRecord[]>(INITIAL_MAINTENANCE);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>(INITIAL_EXPENSES);
  const [notifications, setNotifications] = useState<AppNotification[]>(INITIAL_NOTIFICATIONS);
  const [chargingSessions, setChargingSessions] = useState<ChargingSession[]>(INITIAL_CHARGING_SESSIONS);
  const [orders, setOrders] = useState<PDVRPOrder[]>(INITIAL_ORDERS);
  const [depotGrid, setDepotGrid] = useState<DepotGridState>(INITIAL_DEPOT_GRID);
  const [activeStressTest, setActiveStressTest] = useState<StressProfileId>('BASELINE');
  const [overrideAuditLogs, setOverrideAuditLogs] = useState<OverrideAuditEntry[]>([]);
  const [isOfflineMode, setIsOfflineMode] = useState(false);
  const [offlineQueue, setOfflineQueue] = useState<OfflineDriverEvent[]>([]);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const [mlServerUrl, setMlServerUrl] = useState<string>(() => getDefaultMlServerUrl());
  const [mlStatus, setMlStatus] = useState<'idle' | 'checking' | 'connected' | 'offline'>('idle');
  const [mlLoading, setMlLoading] = useState(false);
  const [mlError, setMlError] = useState<string | null>(null);
  const [mlHealth, setMlHealth] = useState<MlHealthResponse | null>(null);
  const [mlScenarioId, setMlScenarioId] = useState<string | null>(null);
  const [mlPlan, setMlPlan] = useState<MlPlanResponse | null>(null);
  const [mlOrderPredictions, setMlOrderPredictions] = useState<Record<string, MlOrderPrediction>>({});
  const [mlCompare, setMlCompare] = useState<MlCompareResponse | null>(null);
  const [mlSessionId, setMlSessionId] = useState<string | null>(null);
  const [mlSessionPolicy, setMlSessionPolicy] = useState<string | null>(null);
  const [mlLiveState, setMlLiveState] = useState<MlLiveState | null>(null);
  const [mlFeedback, setMlFeedback] = useState<MlFeedbackSummary | null>(null);
  const [excludedOrderVehicles, setExcludedOrderVehicles] = useState<Record<string, string[]>>({});
  const [focusedVehicleId, setFocusedVehicleId] = useState<string | 'ALL'>('ALL');
  const [tripPlans, setTripPlans] = useState<VehicleTripPlan[]>(() =>
    buildCompleteTripPlans(INITIAL_VEHICLES, INITIAL_DRIVERS, INITIAL_ORDERS, INITIAL_STATIONS)
  );
  const [tomtomApiKey, setTomtomApiKey] = useState<string>(() => getDefaultTomTomApiKey());
  const [liveTraffic, setLiveTraffic] = useState<TomTomTrafficSnapshot>(() => buildEstimatedNagpurTraffic(14));
  const [trafficLoading, setTrafficLoading] = useState(false);
  const [showTrafficOnMap, setShowTrafficOnMap] = useState(false);
  const [routeTrafficOverlays, setRouteTrafficOverlays] = useState<RouteTrafficOverlay[]>([]);
  const [trafficZones, setTrafficZones] = useState<HighTrafficArea[]>([]);
  const [subscription, setSubscription] = useState<ManagerSubscriptionState>({
    activePlanId: 'monthly_1',
    planName: 'Monthly Plan',
    priceUsd: 10,
    durationMonths: 1,
    status: 'Active',
    startedOn: '2026-12-01',
    renewsOn: '2027-01-01',
    autoRenew: true,
    paymentMethod: 'Visa Corporate •••• 4242',
    invoices: [
      { id: 'INV-9001', date: '2026-12-01', planName: 'Monthly Plan ($10 / 1 mo)', amountUsd: 10, status: 'Paid' },
    ],
  });

  const addToast = useCallback((title: string, description?: string, type: ToastMessage['type'] = 'success') => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, title, description, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const loginManager = useCallback((_email: string, _password: string) => {
    setAuth({ isAuthenticated: true, role: 'manager', currentDriverId: null });
    addToast('Welcome back', `Signed in as ${company.managerName} (Company Manager)`, 'success');
    return true;
  }, [addToast, company.managerName]);

  const loginDriver = useCallback((companyId: string, driverId: string, _password: string) => {
    const cid = companyId.trim().toUpperCase();
    const did = driverId.trim().toUpperCase();
    const found = drivers.find((d) => d.id.toUpperCase() === did);
    if (cid !== company.companyId.toUpperCase() && cid !== 'COMP-10024') {
      return { ok: false, error: `Company ID not recognized. Try ${company.companyId}.` };
    }
    if (!found) {
      return { ok: false, error: 'Driver ID not found. Try DRV-001 or DRV-002.' };
    }
    if (found.accountStatus === 'Deactivated') {
      return { ok: false, error: 'This driver account is deactivated. Contact your Company Manager.' };
    }
    setAuth({ isAuthenticated: true, role: 'driver', currentDriverId: found.id });
    addToast(`Hello, ${found.name}`, 'Signed in to VoltFleet Driver App', 'success');
    return { ok: true };
  }, [drivers, company.companyId, addToast]);

  const registerCompany = useCallback((info: Omit<CompanyInfo, 'companyId'>) => {
    const newId = `COMP-${Math.floor(10025 + Math.random() * 8900)}`;
    setCompany({ ...info, companyId: newId });
    addToast('Company registered', `Your Company ID is ${newId}`, 'success');
    return newId;
  }, [addToast]);

  const logout = useCallback(() => {
    setAuth({ isAuthenticated: false, role: null, currentDriverId: null });
    addToast('Signed out', 'You have been logged out safely.', 'info');
  }, [addToast]);

  const updateCompany = useCallback((updates: Partial<CompanyInfo>) => {
    setCompany((prev) => ({ ...prev, ...updates }));
    addToast('Company profile updated', 'Changes saved to local workspace.', 'success');
  }, [addToast]);

  const addVehicle = useCallback((v: Omit<Vehicle, 'id'>) => {
    const nextNum = 101 + vehicles.length + Math.floor(Math.random() * 10);
    const id = `EV-${nextNum}`;
    setVehicles((prev) => [{ ...v, id }, ...prev]);
    addToast('EV added to fleet', `${id} • ${v.model}`, 'success');
  }, [vehicles.length, addToast]);

  const updateVehicle = useCallback((id: string, updates: Partial<Vehicle>) => {
    setVehicles((prev) => prev.map((v) => (v.id === id ? { ...v, ...updates } : v)));
    addToast('Vehicle updated', `${id} details saved.`, 'success');
  }, [addToast]);

  const deleteVehicle = useCallback((id: string) => {
    setVehicles((prev) => prev.filter((v) => v.id !== id));
    addToast('Vehicle removed', `${id} deleted from fleet.`, 'info');
  }, [addToast]);

  const addDriver = useCallback((d: Omit<Driver, 'id' | 'companyId' | 'totalJourneys' | 'totalEnergyUsedKwh' | 'joinedDate' | 'avgEfficiencyScore'>) => {
    const id = `DRV-00${drivers.length + 1}`;
    const tempPassword = d.tempPassword || `VF-${Math.floor(1000 + Math.random() * 8999)}`;
    const newDriver: Driver = {
      ...d,
      id,
      companyId: company.companyId,
      totalJourneys: 0,
      totalEnergyUsedKwh: 0,
      avgEfficiencyScore: 90,
      joinedDate: new Date().toISOString().slice(0, 10),
      mustChangePassword: d.mustChangePassword ?? true,
      tempPassword,
    };
    setDrivers((prev) => [newDriver, ...prev]);
    addToast('Driver added', `${id} • Temp PW: ${tempPassword}`, 'success');
    return newDriver;
  }, [drivers.length, company.companyId, addToast]);

  const updateDriver = useCallback((id: string, updates: Partial<Driver>) => {
    setDrivers((prev) => prev.map((d) => (d.id === id ? { ...d, ...updates } : d)));
    addToast('Driver updated', `${id} profile saved.`, 'success');
  }, [addToast]);

  const completePasswordChange = useCallback((driverId: string, _newPassword: string) => {
    setDrivers((prev) =>
      prev.map((d) => (d.id === driverId ? { ...d, mustChangePassword: false, tempPassword: undefined } : d))
    );
    addToast('Password updated', 'Welcome to your Driver Dashboard!', 'success');
  }, [addToast]);

  const addJourney = useCallback((j: Omit<Journey, 'id'>) => {
    const id = `JRN-${507 + journeys.length}`;
    setJourneys((prev) => [{ ...j, id }, ...prev]);
    addToast('Journey scheduled', `${id}: ${j.origin} → ${j.destination}`, 'success');
  }, [journeys.length, addToast]);

  const updateJourney = useCallback((id: string, updates: Partial<Journey>) => {
    setJourneys((prev) => prev.map((j) => (j.id === id ? { ...j, ...updates } : j)));
    addToast('Journey updated', `${id} details saved.`, 'success');
  }, [addToast]);

  const transitionJourneyStatus = useCallback((id: string, status: JourneyStatus) => {
    const targetJ = journeys.find((j) => j.id === id);
    setJourneys((prev) =>
      prev.map((j) => {
        if (j.id !== id) return j;
        if (status === 'Completed') {
          return {
            ...j,
            status,
            actualEnergyKwh: j.actualEnergyKwh ?? Number((j.expectedEnergyKwh * 0.96).toFixed(1)),
            finalBatteryPct: j.finalBatteryPct ?? Math.max(10, j.expectedArrivalBatteryPct + 1),
          };
        }
        return { ...j, status };
      })
    );
    if (targetJ) {
      if (status === 'Active') {
        setVehicles((prev) => prev.map((v) => (v.id === targetJ.vehicleId ? { ...v, status: 'On Journey' } : v)));
      } else if (status === 'Completed') {
        setVehicles((prev) =>
          prev.map((v) =>
            v.id === targetJ.vehicleId
              ? {
                  ...v,
                  status: 'Available',
                  location: targetJ.destination,
                  currentBatteryPct: targetJ.finalBatteryPct ?? Math.max(15, targetJ.expectedArrivalBatteryPct),
                }
              : v
          )
        );
      }
    }
    const label = status === 'Active' ? 'Journey started / resumed' : `Journey marked ${status}`;
    addToast(label, `${id} status updated.`, 'info');
  }, [journeys, addToast]);

  const addStation = useCallback((s: Omit<ChargingStation, 'id'>) => {
    const id = `CS-0${stations.length + 1}`;
    setStations((prev) => [{ ...s, id }, ...prev]);
    addToast('Charging station added', `${id} • ${s.name}`, 'success');
  }, [stations.length, addToast]);

  const updateStation = useCallback((id: string, updates: Partial<ChargingStation>) => {
    setStations((prev) => prev.map((s) => (s.id === id ? { ...s, ...updates } : s)));
    addToast('Station updated', `${id} details saved.`, 'success');
  }, [addToast]);

  const addOptimizationResult = useCallback((r: OptimizationResult) => {
    setOptimizationHistory((prev) => [r, ...prev]);
  }, []);

  const updateOptimizationStatus = useCallback((id: string, status: OptimizationResult['status']) => {
    setOptimizationHistory((prev) => prev.map((o) => (o.id === id ? { ...o, status } : o)));
    addToast(`Plan ${status}`, `${id} has been marked as ${status}.`, status === 'Approved' ? 'success' : 'warning');
  }, [addToast]);

  const addDelivery = useCallback((d: Omit<Delivery, 'id'>) => {
    const id = `DEL-${304 + deliveries.length}`;
    setDeliveries((prev) => [{ ...d, id }, ...prev]);
    addToast('Delivery created', `${id} assigned to ${d.driverId}`, 'success');
  }, [deliveries.length, addToast]);

  const updateDeliveryStatus = useCallback((id: string, status: DeliveryStatus, notes?: string, proofCaptured?: boolean) => {
    setDeliveries((prev) =>
      prev.map((d) =>
        d.id === id
          ? { ...d, status, notes: notes ?? d.notes, proofCaptured: proofCaptured ?? d.proofCaptured }
          : d
      )
    );
    addToast('Delivery updated', `${id} marked as ${status}.`, status === 'Delivered' ? 'success' : 'info');
  }, [addToast]);

  const addMaintenanceRecord = useCallback((m: Omit<MaintenanceRecord, 'id'>) => {
    const id = `MNT-${204 + maintenanceRecords.length}`;
    setMaintenanceRecords((prev) => [{ ...m, id }, ...prev]);
    if (m.category === 'Breakdown' || m.priority === 'Critical') {
      setVehicles((prev) => prev.map((v) => (v.id === m.vehicleId ? { ...v, status: 'Maintenance' } : v)));
    }
    addToast('Maintenance logged', `${id} • ${m.title}`, 'warning');
  }, [maintenanceRecords.length, addToast]);

  const completeMaintenance = useCallback((id: string) => {
    const rec = maintenanceRecords.find((m) => m.id === id);
    setMaintenanceRecords((prev) => prev.map((m) => (m.id === id ? { ...m, status: 'Completed' } : m)));
    if (rec) {
      setVehicles((prev) => prev.map((v) => (v.id === rec.vehicleId ? { ...v, status: 'Available' } : v)));
    }
    addToast('Maintenance completed', `${id} marked completed.`, 'success');
  }, [maintenanceRecords, addToast]);

  const addExpense = useCallback((e: Omit<ExpenseRecord, 'id'>) => {
    const id = `EXP-${406 + expenses.length}`;
    setExpenses((prev) => [{ ...e, id }, ...prev]);
    addToast('Expense recorded', `₹${e.amount} • ${e.category}`, 'success');
  }, [expenses.length, addToast]);

  const markNotificationRead = useCallback((id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
  }, []);

  const clearNotifications = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    addToast('Alerts cleared', 'All notifications marked as read.', 'info');
  }, [addToast]);

  const startChargingSession = useCallback((vehicleId: string, driverId: string, stationId: string) => {
    const st = stations.find((s) => s.id === stationId);
    const id = `CHG-${702 + chargingSessions.length}`;
    setChargingSessions((prev) => [
      {
        id,
        vehicleId,
        driverId,
        stationId,
        stationName: st?.name || stationId,
        startedAt: 'Just now',
        energyAddedKwh: 0,
        durationMin: 0,
        cost: 0,
        active: true,
      },
      ...prev,
    ]);
    setVehicles((prev) => prev.map((v) => (v.id === vehicleId ? { ...v, status: 'Charging' } : v)));
    addToast('Charging started', `${vehicleId} at ${st?.name || stationId}`, 'success');
  }, [stations, chargingSessions.length, addToast]);

  const endChargingSession = useCallback((id: string) => {
    const session = chargingSessions.find((c) => c.id === id);
    const st = stations.find((s) => s.id === session?.stationId);
    const ev = vehicles.find((v) => v.id === session?.vehicleId);
    const addedPct = 28;
    const energy = Number((((ev?.batteryCapacityKwh ?? 21.3) * addedPct) / 100).toFixed(1));
    const cost = Math.round(energy * (st?.costPerKwh || 12));
    setChargingSessions((prev) =>
      prev.map((c) =>
        c.id === id
          ? { ...c, active: false, endedAt: 'Just now', energyAddedKwh: energy, durationMin: 18, cost }
          : c
      )
    );
    if (session) {
      setVehicles((prev) =>
        prev.map((v) =>
          v.id === session.vehicleId
            ? { ...v, status: 'Available', currentBatteryPct: Math.min(80, v.currentBatteryPct + addedPct) }
            : v
        )
      );
      setExpenses((prev) => [
        {
          id: `EXP-${406 + prev.length}`,
          date: new Date().toISOString().slice(0, 10),
          category: 'Charging',
          vehicleId: session.vehicleId,
          description: `${session.stationName} • ${energy} kWh`,
          amount: cost,
        },
        ...prev,
      ]);
    }
    addToast('Charging completed', `Added ${energy} kWh • Est. ₹${cost}`, 'success');
  }, [chargingSessions, stations, vehicles, addToast]);

  const toggleDepotDerate = useCallback(() => {
    setDepotGrid((prev) => {
      const nextStatus = prev.gridStatus === 'NORMAL' ? 'DERATED' : 'NORMAL';
      const nextCap = nextStatus === 'DERATED' ? prev.deratedLoadKw : prev.sanctionedLoadKw;
      addToast(
        nextStatus === 'DERATED' ? 'Depot Grid DERATED' : 'Depot Grid Restored',
        `Active transformer cap set to ${nextCap} kW`,
        nextStatus === 'DERATED' ? 'warning' : 'success'
      );
      return {
        ...prev,
        gridStatus: nextStatus,
        activeCapKw: nextCap,
        currentLoadKw: Math.min(prev.currentLoadKw, nextCap),
      };
    });
  }, [addToast]);

  const setStressProfile = useCallback((profile: StressProfileId) => {
    setActiveStressTest(profile);
    setDepotGrid((prev) => ({
      ...prev,
      ambientTempC: profile === 'HIGH_HEAT_42C' ? 42 : 32,
      gridStatus: profile === 'PEAK_SURGE_DERATE' ? 'DERATED' : 'NORMAL',
      activeCapKw: profile === 'PEAK_SURGE_DERATE' ? prev.deratedLoadKw : prev.sanctionedLoadKw,
    }));
    addToast('Stress profile applied', `Simulation running: ${profile}`, 'info');
  }, [addToast]);

  const injectUrgentSurge = useCallback(() => {
    setOrders((prev) => {
      const existingIds = new Set(prev.map((o) => o.id));
      const toAdd = SURGE_URGENT_ORDERS.filter((u) => !existingIds.has(u.id));
      if (toAdd.length === 0) return prev;
      return [...toAdd, ...prev];
    });
    addToast('+30% Urgent Surge Injected', '5 critical midday orders added for frozen-prefix re-optimization.', 'warning');
  }, [addToast]);

  const recordOptimizationDecision = useCallback(
    (runId: string, decision: 'Approved' | 'Overridden', reason = 'Manager approved') => {
      setOverrideAuditLogs((prev) => [
        {
          id: `AUD-${101 + prev.length}`,
          runId,
          timestamp: new Date().toISOString().slice(11, 16),
          reason,
          decision,
        },
        ...prev,
      ]);
      addToast(`Optimization ${decision}`, reason, decision === 'Approved' ? 'success' : 'warning');
    },
    [addToast]
  );

  const processTelemetryEvent = useCallback(
    (evItem: OfflineDriverEvent): OfflineDriverEvent => {
      const v = vehicles.find((x) => x.id === evItem.vehicleId);
      const hasSession = chargingSessions.some((cs) => cs.active && cs.vehicleId === evItem.vehicleId);
      if (v && evItem.reportedSocPct !== undefined) {
        const check = evaluateTelemetrySanity({
          previousSocPct: v.currentBatteryPct,
          reportedSocPct: evItem.reportedSocPct,
          elapsedMin: 4,
          batteryCapacityKwh: v.batteryCapacityKwh,
          maxChargerKw: v.maxChargingPowerKw,
          activeChargingSession: hasSession,
        });
        if (!check.ok) {
          setNotifications((prev) => [
            {
              id: `NTF-SAN-${Date.now()}`,
              title: `Sanity Flag • ${v.id}`,
              message: check.reason || 'Impossible SoC change rejected.',
              category: 'System',
              timestamp: 'Just now',
              read: false,
              role: 'manager',
            },
            ...prev,
          ]);
          return { ...evItem, synced: true, sanityFlagged: true, sanityReason: check.reason };
        }
        setVehicles((prev) =>
          prev.map((x) => (x.id === v.id ? { ...x, currentBatteryPct: evItem.reportedSocPct! } : x))
        );
      }
      return { ...evItem, synced: true, sanityFlagged: false };
    },
    [vehicles, chargingSessions]
  );

  const submitDriverTelemetry = useCallback(
    (vehicleId: string, driverId: string, reportedSocPct: number) => {
      const newEvt: OfflineDriverEvent = {
        clientEventId: `evt-${Date.now()}`,
        seq: offlineQueue.length + 1,
        recordedAt: new Date().toISOString().slice(11, 19),
        type: 'SOC_SNAPSHOT',
        vehicleId,
        driverId,
        reportedSocPct,
        synced: false,
      };
      if (isOfflineMode) {
        setOfflineQueue((prev) => [newEvt, ...prev]);
        addToast('Queued Offline', `${reportedSocPct}% SoC saved locally for sync.`, 'info');
        return;
      }
      const processed = processTelemetryEvent(newEvt);
      setOfflineQueue((prev) => [processed, ...prev]);
      if (processed.sanityFlagged) {
        addToast('Telemetry Sanity Flagged', processed.sanityReason, 'error');
      } else {
        addToast('Telemetry Synced', `${vehicleId} updated to ${reportedSocPct}% SoC.`, 'success');
      }
    },
    [isOfflineMode, offlineQueue.length, processTelemetryEvent, addToast]
  );

  const syncOfflineQueue = useCallback(() => {
    const pending = offlineQueue.filter((e) => !e.synced);
    if (pending.length === 0) return;
    let flaggedCount = 0;
    setOfflineQueue((prev) =>
      prev.map((e) => {
        if (e.synced) return e;
        const res = processTelemetryEvent(e);
        if (res.sanityFlagged) flaggedCount += 1;
        return res;
      })
    );
    addToast(
      'Offline Batch Synced',
      flaggedCount > 0 ? `${pending.length} synced (${flaggedCount} flagged by Sanity Guard)` : `${pending.length} queued events synced cleanly.`,
      flaggedCount > 0 ? 'warning' : 'success'
    );
  }, [offlineQueue, processTelemetryEvent, addToast]);

  const buildMlFleetPayload = useCallback(
    (overrides?: {
      vehiclesOverride?: Vehicle[];
      ordersOverride?: PDVRPOrder[];
      journeysOverride?: Journey[];
      excludedOverride?: Record<string, string[]>;
      seed?: number;
    }): MlFleetPredictPayload => {
      const activeVehicles = overrides?.vehiclesOverride || vehicles;
      const activeOrders = overrides?.ordersOverride || orders;
      const activeJourneys = overrides?.journeysOverride || journeys;
      const activeExcluded = overrides?.excludedOverride || excludedOrderVehicles;

      const pendingList = activeOrders.filter((o) => o.status === 'Pending');
      const targetOrders =
        pendingList.length > 0
          ? pendingList
          : activeOrders.filter((o) => o.status !== 'Completed').slice(0, 12);

      const useBusySchedule = pendingList.length > 0;
      const trafficScale = Number(
        Math.max(0.8, Math.min(2.5, 28 / Math.max(10, liveTraffic.currentSpeedKmh || 24))).toFixed(2)
      );

      return {
        vehicles: activeVehicles.map((v) => {
          const curCoord = getLocationCoords(v.location, v.id);
          const bInfo = getVehicleBusyInfo(v, activeJourneys, activeOrders);
          const nextCoord = getLocationCoords(bInfo.nextFreeLocation || v.location, v.id);
          return {
            id: v.id,
            battery_kwh: v.batteryCapacityKwh,
            battery_health_pct: v.batteryHealthPct,
            current_soc_pct: v.currentBatteryPct,
            efficiency_kwh_per_km: v.efficiencyKwhPerKm,
            max_payload_kg: v.maxPayloadKg ?? 1000,
            max_charging_power_kw: v.maxChargingPowerKw,
            status: v.status,
            lat: curCoord.latitude,
            lon: curCoord.longitude,
            is_busy: useBusySchedule ? bInfo.isBusy : false,
            available_after_min: useBusySchedule ? bInfo.firstDeliveryMin : 0,
            next_free_lat: nextCoord.latitude,
            next_free_lon: nextCoord.longitude,
            busy_reason: bInfo.reasonLabel,
          };
        }),
        orders: (targetOrders.length > 0 ? targetOrders : activeOrders.slice(0, 6)).map((o) => {
          const pCoord = getLocationCoords(o.pickupLocation);
          const dCoord = getLocationCoords(o.dropLocation);
          const wStart = o.status === 'Pending' ? 0 : parseClockToSimMin(o.windowStart, 0);
          const rawSpan = Math.max(180, parseClockToSimMin(o.windowEnd, 360) - parseClockToSimMin(o.windowStart, 0));
          return {
            id: o.id,
            pickup_lat: pCoord.latitude,
            pickup_lon: pCoord.longitude,
            drop_lat: dCoord.latitude,
            drop_lon: dCoord.longitude,
            weight_kg: Math.max(5, o.weightKg),
            priority: o.priority === 'Critical' || o.priority === 'High' ? 'urgent' : 'normal',
            divisible: o.weightKg > 500,
            window_start_min: wStart,
            window_end_min: Math.min(900, wStart + rawSpan),
            status: o.status,
          };
        }),
        excluded_vehicles_by_order: activeExcluded,
        traffic_scale: trafficScale,
        seed: overrides?.seed ?? 42,
      };
    },
    [vehicles, orders, journeys, excludedOrderVehicles, liveTraffic.currentSpeedKmh]
  );

  const runMlPredictSync = useCallback(
    async (options?: {
      urlOverride?: string;
      vehiclesOverride?: Vehicle[];
      ordersOverride?: PDVRPOrder[];
      journeysOverride?: Journey[];
      excludedOverride?: Record<string, string[]>;
      seed?: number;
      silent?: boolean;
    }): Promise<boolean> => {
      const targetUrl = (options?.urlOverride || mlServerUrl).trim();
      setMlLoading(true);
      setMlError(null);
      try {
        const h = await mlApi.fetchHealth(targetUrl);
        setMlHealth(h);
        setMlStatus('connected');

        const payload = buildMlFleetPayload({
          vehiclesOverride: options?.vehiclesOverride,
          ordersOverride: options?.ordersOverride,
          journeysOverride: options?.journeysOverride,
          excludedOverride: options?.excludedOverride,
          seed: options?.seed,
        });

        const resp = await mlApi.predictFleetPlan(targetUrl, payload, true);
        setMlScenarioId(resp.scenario_id);
        setMlPlan(resp);
        setMlOrderPredictions(resp.order_predictions || {});

        // Sync real ML energy/distance/SoC predictions into Confirmed Vehicle Trip Plans (preserving manual edits)
        if (resp.vehicle_plans?.length) {
          setTripPlans((prev) =>
            prev.map((tp) => {
              if (tp.editedManually) return tp;
              const vp = resp.vehicle_plans.find((x) => x.van_id === tp.vehicleId);
              if (!vp || vp.assigned_jobs.length === 0) return tp;
              const startStep = vp.steps?.[0]?.start_min ?? 0;
              const endStep = vp.steps?.[vp.steps.length - 1]?.end_min;
              const totalDur =
                endStep !== undefined && endStep !== null
                  ? Math.max(10, Math.round(endStep - startStep))
                  : Math.max(10, Math.round((vp.total_distance_km / 24) * 60));
              return {
                ...tp,
                totalDistanceKm: vp.total_distance_km > 0 ? Number(vp.total_distance_km.toFixed(1)) : tp.totalDistanceKm,
                estimatedDurationMin: totalDur,
                estimatedCostInr: Math.round(vp.total_cost_inr || tp.estimatedCostInr),
                expectedArrivalBatteryPct: Math.round(vp.end_soc_pct),
                expectedBatteryDropPct: Math.max(0, Math.round(vp.start_soc_pct - vp.end_soc_pct)),
              };
            })
          );
        }

        try {
          const compared = await mlApi.comparePolicies(targetUrl, {
            scenario_id: resp.scenario_id,
            seed: options?.seed ?? 42,
          });
          setMlCompare(compared);
        } catch {
          // Compare table is optional if quick predict succeeds
        }

        try {
          const fb = await mlApi.getFeedback(targetUrl);
          setMlFeedback(fb);
        } catch {
          // Feedback summary optional
        }

        if (!options?.silent) {
          addToast(
            h.model_loaded ? 'PPO ML Predictions Ready' : 'ML Server Predictions Ready',
            `${Object.keys(resp.order_predictions || {}).length} orders scheduled (${h.model_loaded ? 'Central MaskablePPO' : 'Smart Horizon Optimizer'}).`,
            'success'
          );
        }
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'ML prediction sync failed';
        setMlStatus('offline');
        setMlError(msg);
        if (!options?.silent) {
          addToast('ML Server Unreachable', 'Check uvicorn on port 8000; using offline fallback.', 'warning');
        }
        return false;
      } finally {
        setMlLoading(false);
      }
    },
    [mlServerUrl, buildMlFleetPayload, addToast]
  );

  const checkMlHealth = useCallback(
    async (overrideUrl?: string): Promise<MlHealthResponse | null> => {
      const targetUrl = (overrideUrl || mlServerUrl).trim();
      setMlStatus('checking');
      setMlError(null);
      try {
        const h = await mlApi.fetchHealth(targetUrl);
        setMlHealth(h);
        setMlStatus('connected');
        runMlPredictSync({ urlOverride: targetUrl, silent: true }).catch(() => {});
        return h;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to reach ML server';
        setMlStatus('offline');
        setMlHealth(null);
        setMlError(msg);
        return null;
      }
    },
    [mlServerUrl, runMlPredictSync]
  );

  useEffect(() => {
    checkMlHealth().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const syncSyntheticDataToMl = useCallback(
    async (seed = 42): Promise<boolean> => {
      return runMlPredictSync({ seed, silent: false });
    },
    [runMlPredictSync]
  );

  const modifyMlAssignment = useCallback(
    async (jobId: string, newVanId: string) => {
      if (!mlPlan) return;
      setMlLoading(true);
      try {
        const nextOverrides = { ...(mlPlan.overrides || {}), [jobId]: newVanId };
        const updated = await mlApi.modifyPlan(mlServerUrl, mlPlan.plan_id, nextOverrides, true);
        setMlPlan(updated);
        const fb = await mlApi.getFeedback(mlServerUrl);
        setMlFeedback(fb);
        addToast('ML Plan Modified', `${jobId} reassigned to ${newVanId}. Override logged.`, 'info');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Modify failed';
        addToast('Override Failed', msg, 'error');
      } finally {
        setMlLoading(false);
      }
    },
    [mlPlan, mlServerUrl, addToast]
  );

  const approveAndDispatchMlPlan = useCallback(async () => {
    if (!mlPlan) return;
    setMlLoading(true);
    try {
      const approved = await mlApi.approvePlan(mlServerUrl, mlPlan.plan_id, mlPlan.state_fingerprint);
      setMlPlan(approved);
      await mlApi.dispatchPlan(mlServerUrl, approved.plan_id);
      setMlPlan((prev) => (prev ? { ...prev, status: 'DISPATCHED' } : prev));
      recordOptimizationDecision(approved.plan_id, 'Approved', 'Approved & dispatched via ML Engine');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Approve/dispatch failed';
      addToast('Dispatch Failed', msg, 'error');
    } finally {
      setMlLoading(false);
    }
  }, [mlPlan, mlServerUrl, recordOptimizationDecision, addToast]);

  const startMlLiveSession = useCallback(
    async (policy?: string, seed = 20001): Promise<string | null> => {
      setMlLoading(true);
      setMlError(null);
      try {
        let h = mlHealth;
        if (!h) {
          h = await mlApi.fetchHealth(mlServerUrl);
          setMlHealth(h);
          setMlStatus('connected');
        }
        const chosenPolicy = policy || (h.model_loaded ? 'ppo' : 'rolling_horizon');
        const numVans = Math.min(15, Math.max(3, vehicles.length));
        const numJobs = Math.max(1, Math.min(40, orders.length));
        const created = await mlApi.createSession(mlServerUrl, {
          scenario_id: mlScenarioId || undefined,
          seed,
          num_vans: numVans,
          num_jobs: numJobs,
          policy: chosenPolicy,
          allow_fallback: true,
        });
        setMlSessionId(created.session_id);
        setMlSessionPolicy(created.policy);
        const state = await mlApi.getSessionState(mlServerUrl, created.session_id);
        setMlLiveState(state);
        addToast('ML Live Session Started', `Policy: ${created.policy} • Clock ${state.clock_str}`, 'success');
        return created.session_id;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Session start failed';
        setMlError(msg);
        addToast('Session Failed', msg, 'error');
        return null;
      } finally {
        setMlLoading(false);
      }
    },
    [mlHealth, mlScenarioId, mlServerUrl, vehicles.length, orders.length, addToast]
  );

  const stepMlLiveSession = useCallback(
    async (dtMin = 4.0) => {
      if (!mlSessionId) return;
      try {
        await mlApi.tickSession(mlServerUrl, mlSessionId, dtMin);
        const state = await mlApi.getSessionState(mlServerUrl, mlSessionId);
        setMlLiveState(state);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Tick error';
        setMlError(msg);
      }
    },
    [mlSessionId, mlServerUrl]
  );

  const triggerMlDisruption = useCallback(
    async (
      type: 'breakdown' | 'charger_outage' | 'traffic' | 'road_closure' | 'urgent_job',
      targetId?: string
    ) => {
      if (!mlSessionId) return;
      try {
        await mlApi.disruptSession(mlServerUrl, mlSessionId, {
          type,
          van_id: type === 'breakdown' ? targetId || 'V01' : undefined,
          charger_id: type === 'charger_outage' ? targetId || 'C1' : undefined,
          zone: type === 'traffic' || type === 'road_closure' ? 0 : undefined,
          duration_min: 35,
        });
        const state = await mlApi.getSessionState(mlServerUrl, mlSessionId);
        setMlLiveState(state);
        addToast('Live Disruption Injected', `${type.replace('_', ' ')} applied at ${state.clock_str}`, 'warning');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Disruption failed';
        addToast('Disruption Failed', msg, 'error');
      }
    },
    [mlSessionId, mlServerUrl, addToast]
  );

  const injectMlLiveOrder = useCallback(async () => {
    if (!mlSessionId) return;
    try {
      await mlApi.addSessionJob(mlServerUrl, mlSessionId, {
        pickup_hub_idx: 1,
        weight_kg: 185,
        deadline_in_min: 95,
        priority: 'urgent',
        divisible: false,
      });
      const state = await mlApi.getSessionState(mlServerUrl, mlSessionId);
      setMlLiveState(state);
      addToast('Incoming ML Order', 'Urgent order added to active Nagpur simulation.', 'info');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Add job failed';
      addToast('Add Order Failed', msg, 'error');
    }
  }, [mlSessionId, mlServerUrl, addToast]);

  const learnFromMlFeedback = useCallback(async () => {
    setMlLoading(true);
    try {
      await mlApi.learnFromFeedback(mlServerUrl);
      const fb = await mlApi.getFeedback(mlServerUrl);
      setMlFeedback(fb);
      addToast('AI Adapted', 'KL-anchored PPO policy fine-tuned from manager overrides.', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Adaptation skipped or failed';
      addToast('AI Learn Info', msg, 'info');
    } finally {
      setMlLoading(false);
    }
  }, [mlServerUrl, addToast]);

  const fetchDriverMlView = useCallback(
    async (appVehicleId?: string): Promise<MlDriverLiveView | null> => {
      if (!mlSessionId) return null;
      try {
        const hasExactId = Boolean(appVehicleId && mlLiveState?.vehicles?.some((v) => v.id === appVehicleId));
        const vid = hasExactId && appVehicleId ? appVehicleId : toMlVanId(appVehicleId);
        return await mlApi.getDriverLiveView(mlServerUrl, mlSessionId, vid);
      } catch {
        return null;
      }
    },
    [mlSessionId, mlLiveState, mlServerUrl]
  );

  const stopMlLiveSession = useCallback(() => {
    setMlSessionId(null);
    setMlSessionPolicy(null);
    setMlLiveState(null);
  }, []);

  const refreshTripPlans = useCallback(() => {
    setTripPlans(buildCompleteTripPlans(vehicles, drivers, orders, stations));
  }, [vehicles, drivers, orders, stations]);

  const updateTripPlanManually = useCallback(
    async (vehicleId: string, updatedPlan: VehicleTripPlan) => {
      const targetVehicle = vehicles.find((v) => v.id === vehicleId);
      if (!targetVehicle) return;
      const recalculated = recalculateEditedTripPlan(updatedPlan, targetVehicle, stations);
      setTripPlans((prev) => prev.map((p) => (p.vehicleId === vehicleId ? recalculated : p)));
      recordOptimizationDecision(
        `TRIP-${vehicleId}`,
        'Overridden',
        `Edited trip for ${vehicleId}: ${recalculated.stops.length} stops, arrival SoC ${recalculated.expectedArrivalBatteryPct}%`
      );

      if (mlPlan) {
        const usesLegacyVans = mlPlan.vehicle_plans.some((vp) => /^V\d+$/.test(vp.van_id));
        const mlVan = usesLegacyVans ? toMlVanId(vehicleId) : vehicleId;
        const seqSteps = recalculated.stops
          .filter((st) => st.orderId || st.stationId)
          .map((st) => ({
            kind: st.kind === 'charge' ? 'charger' : 'job',
            target_id: st.kind === 'charge' ? (st.stationId || 'C1').replace(/^CS-0?/i, 'C') : String(st.orderId),
          }));
        if (seqSteps.length > 0 && mlPlan.status !== 'DISPATCHED' && mlPlan.status !== 'COMPLETED') {
          try {
            const updatedMl = await mlApi.modifyPlan(mlServerUrl, mlPlan.plan_id, {}, true, {
              [mlVan]: seqSteps,
            });
            setMlPlan(updatedMl);
          } catch {
            // Local manual plan already saved; ML backend sync is best-effort
          }
        }
      }
    },
    [vehicles, stations, recordOptimizationDecision, mlPlan, mlServerUrl]
  );

  const allocateAndScheduleOrder = useCallback(
    (params: {
      pickupLocation: string;
      dropLocation: string;
      payloadKg: number;
      requiresReefer?: boolean;
    }): LocationAllocationOutcome => {
      const outcome = allocateVehicleByLocation({
        vehicles,
        drivers,
        stations,
        journeys,
        orders,
        ...params,
      });

      const rec = outcome.recommendation || outcome.queuedRecommendation;
      if (!rec) {
        addToast('All Matching EVs Busy', outcome.busyMessage || 'No available vehicle right now.', 'warning');
        return outcome;
      }
      const newOrderId = `ORD-${100 + orders.length + 1}`;
      const newOrder: PDVRPOrder = {
        id: newOrderId,
        type: 'DELIVERY',
        pickupLocation: params.pickupLocation,
        dropLocation: params.dropLocation,
        weightKg: params.payloadKg,
        requiresReefer: Boolean(params.requiresReefer),
        windowStart: '10:00',
        windowEnd: '13:00',
        distanceKm: rec.totalDistanceKm,
        priority: 'High',
        status: 'Assigned',
        assignedVehicleId: rec.vehicle.id,
      };
      const nextOrders = [newOrder, ...orders];
      setOrders(nextOrders);
      addJourney({
        driverId: rec.driver.id,
        vehicleId: rec.vehicle.id,
        origin: params.pickupLocation,
        destination: params.dropLocation,
        scheduledDeparture: '2026-12-20 10:00',
        expectedArrival: '2026-12-20 11:30',
        distanceKm: rec.totalDistanceKm,
        initialBatteryPct: rec.vehicle.currentBatteryPct,
        expectedEnergyKwh: rec.estimatedEnergyKwh,
        expectedArrivalBatteryPct: rec.expectedArrivalBatteryPct,
        status: 'Scheduled',
        estimatedDurationMin: rec.estimatedDurationMin,
        recommendedStationId: rec.recommendedStation?.id,
      });
      setTripPlans(buildCompleteTripPlans(vehicles, drivers, nextOrders, stations));
      addToast(
        rec.queuedAfterFirstDelivery
          ? `${rec.vehicle.id} Queued After 1st Delivery`
          : `${rec.vehicle.id} Allocated`,
        rec.queuedAfterFirstDelivery
          ? `1st trip finishes in ~${rec.firstDeliveryEstimatedMin}m (${rec.availableAfterClock}); new delivery ~${rec.estimatedDurationMin}m.`
          : `${rec.deadheadKm} km away • Battery ${rec.vehicle.currentBatteryPct}% → ${rec.expectedArrivalBatteryPct}% (-${rec.batteryDropPct}%)`,
        rec.queuedAfterFirstDelivery ? 'warning' : 'success'
      );
      return outcome;
    },
    [vehicles, drivers, stations, journeys, orders, addJourney, addToast]
  );

  const createPendingOrder = useCallback(
    (params: {
      customerName: string;
      pickupLocation: string;
      dropLocation: string;
      weightKg: number;
      packageDetails: string;
      priority: Delivery['priority'];
      requiresReefer?: boolean;
    }): string => {
      const id = `ORD-${100 + orders.length + deliveries.length + 1}`;
      const dist = computeNagpurDistanceKm(
        getLocationCoords(params.pickupLocation),
        getLocationCoords(params.dropLocation)
      );
      const newOrder: PDVRPOrder = {
        id,
        type: 'DELIVERY',
        pickupLocation: params.pickupLocation,
        dropLocation: params.dropLocation,
        weightKg: params.weightKg,
        requiresReefer: Boolean(params.requiresReefer),
        windowStart: '09:30',
        windowEnd: '13:30',
        distanceKm: dist,
        priority: params.priority,
        status: 'Pending',
      };
      const newDelivery: Delivery = {
        id,
        customerName: params.customerName,
        customerPhone: '+91 98230 44100',
        pickupLocation: params.pickupLocation,
        dropLocation: params.dropLocation,
        packageDetails: params.packageDetails,
        priority: params.priority,
        driverId: 'Pending Review',
        vehicleId: 'Unassigned',
        expectedTime: '2026-12-20 13:30',
        status: 'Pending',
      };
      const nextOrders = [newOrder, ...orders];
      setOrders(nextOrders);
      setDeliveries((prev) => [newDelivery, ...prev]);
      addToast('Order Added to Optimize', `${id} queued in Optimize for AI allocation & 3x simulation.`, 'success');

      // Feed manager's newly created order straight to voltfleet/ML and store real predictions
      runMlPredictSync({ ordersOverride: nextOrders, silent: true }).catch(() => {});
      return id;
    },
    [orders, deliveries.length, addToast, runMlPredictSync]
  );

  const acceptOrderAllocation = useCallback(
    async (params: {
      orderId: string;
      vehicleId: string;
      driverId?: string;
      stationId?: string;
      queuedAfterFirstDelivery?: boolean;
      firstDeliveryMin?: number;
    }) => {
      const ord = orders.find((o) => o.id === params.orderId);
      const veh = vehicles.find((v) => v.id === params.vehicleId);
      if (!ord || !veh) return;

      const mlPred = mlOrderPredictions[ord.id];
      const useMlNumbers = Boolean(mlPred && mlPred.assigned_vehicle_id === veh.id);
      const mlMatchedStationId = useMlNumbers
        ? resolveStationIdFromMlCharger(stations, mlPred?.recommended_charger_id, mlPred?.recommended_charger_name)
        : undefined;

      const alloc = allocateVehicleByLocation({
        vehicles: [veh],
        drivers,
        stations,
        journeys,
        orders,
        pickupLocation: ord.pickupLocation,
        dropLocation: ord.dropLocation,
        payloadKg: ord.weightKg,
        requiresReefer: ord.requiresReefer,
        distanceOverrideKm: ord.distanceKm,
      });
      const rec = alloc.recommendation || alloc.queuedRecommendation;
      const driverId = params.driverId || rec?.driver.id || veh.assignedDriverId || drivers[0]?.id || 'DRV-001';
      const isQueued = useMlNumbers
        ? Boolean(params.queuedAfterFirstDelivery ?? mlPred.queued_after_first_delivery)
        : (params.queuedAfterFirstDelivery ?? Boolean(rec?.queuedAfterFirstDelivery));
      const waitMin = useMlNumbers
        ? (params.firstDeliveryMin ?? Math.round(mlPred.busy_wait_min || 0))
        : (params.firstDeliveryMin ?? rec?.firstDeliveryEstimatedMin ?? 0);

      const nextOrders = orders.map((o) =>
        o.id === ord.id ? { ...o, status: 'Assigned' as const, assignedVehicleId: veh.id } : o
      );
      setOrders(nextOrders);
      setDeliveries((prev) =>
        prev.map((d) =>
          d.id === ord.id
            ? {
                ...d,
                status: 'Assigned',
                vehicleId: veh.id,
                driverId,
                notes: isQueued
                  ? `Starts after 1st delivery completes (+${waitMin} min)`
                  : undefined,
              }
            : d
        )
      );

      const newJourney: Journey = {
        id: `JRN-${500 + journeys.length + 1}`,
        driverId,
        vehicleId: veh.id,
        origin: ord.pickupLocation,
        destination: ord.dropLocation,
        scheduledDeparture: isQueued
          ? `After 1st trip (${rec?.availableAfterClock || `+${waitMin}m`})`
          : '2026-12-20 Immediate',
        expectedArrival: useMlNumbers && mlPred.completed_clock
          ? mlPred.completed_clock
          : (rec?.availableAfterClock || '2026-12-20 12:30'),
        distanceKm: useMlNumbers ? mlPred.distance_km : (rec?.totalDistanceKm || ord.distanceKm),
        initialBatteryPct: useMlNumbers ? mlPred.start_soc_pct : veh.currentBatteryPct,
        expectedEnergyKwh: useMlNumbers
          ? mlPred.estimated_energy_kwh
          : (rec?.estimatedEnergyKwh || Number((ord.distanceKm * veh.efficiencyKwhPerKm).toFixed(1))),
        expectedArrivalBatteryPct: useMlNumbers
          ? mlPred.expected_arrival_soc_pct
          : (rec?.expectedArrivalBatteryPct ?? Math.max(15, veh.currentBatteryPct - 18)),
        status: 'Scheduled',
        estimatedDurationMin: useMlNumbers
          ? mlPred.predicted_duration_min
          : (rec?.estimatedDurationMin || Math.max(15, Math.round((ord.distanceKm / 24) * 60))),
        recommendedStationId: params.stationId ?? mlMatchedStationId ?? rec?.recommendedStation?.id,
      };
      const nextJourneys = [newJourney, ...journeys];
      addJourney({
        driverId: newJourney.driverId,
        vehicleId: newJourney.vehicleId,
        origin: newJourney.origin,
        destination: newJourney.destination,
        scheduledDeparture: newJourney.scheduledDeparture,
        expectedArrival: newJourney.expectedArrival,
        distanceKm: newJourney.distanceKm,
        initialBatteryPct: newJourney.initialBatteryPct,
        expectedEnergyKwh: newJourney.expectedEnergyKwh,
        expectedArrivalBatteryPct: newJourney.expectedArrivalBatteryPct,
        status: 'Scheduled',
        estimatedDurationMin: newJourney.estimatedDurationMin,
        recommendedStationId: newJourney.recommendedStationId,
      });

      const nextVehicles = !isQueued
        ? vehicles.map((v) => (v.id === veh.id ? { ...v, status: 'On Journey' as const } : v))
        : vehicles;
      if (!isQueued) {
        setVehicles(nextVehicles);
      }
      setTripPlans(buildCompleteTripPlans(nextVehicles, drivers, nextOrders, stations));
      recordOptimizationDecision(
        ord.id,
        useMlNumbers ? 'Approved' : 'Overridden',
        isQueued
          ? `Accepted ${veh.id} for ${ord.id} (after 1st delivery +${waitMin}m)`
          : `Accepted ${veh.id} for ${ord.id}`
      );

      if (mlPlan && mlPlan.status !== 'DISPATCHED' && mlPlan.status !== 'COMPLETED') {
        try {
          let activePlan = mlPlan;
          if (!useMlNumbers) {
            const usesLegacyVans = activePlan.vehicle_plans.some((vp) => /^V\d+$/.test(vp.van_id));
            const targetMlId = usesLegacyVans ? toMlVanId(veh.id) : veh.id;
            activePlan = await mlApi.modifyPlan(mlServerUrl, mlPlan.plan_id, { [ord.id]: targetMlId }, true);
          }
          const approved = await mlApi.approvePlan(
            mlServerUrl,
            activePlan.plan_id,
            activePlan.state_fingerprint
          );
          await mlApi.dispatchPlan(mlServerUrl, approved.plan_id);
          setMlPlan({ ...approved, status: 'DISPATCHED' });
        } catch {
          // Local allocation already succeeded cleanly
        }
      }

      if (nextOrders.some((o) => o.status === 'Pending')) {
        runMlPredictSync({
          vehiclesOverride: nextVehicles,
          ordersOverride: nextOrders,
          journeysOverride: nextJourneys,
          silent: true,
        }).catch(() => {});
      }
    },
    [orders, vehicles, drivers, stations, journeys, mlOrderPredictions, addJourney, recordOptimizationDecision, mlPlan, mlServerUrl, runMlPredictSync]
  );

  const rejectOrderAllocation = useCallback(
    async (orderId: string, rejectedVehicleId?: string) => {
      const nextExcluded = rejectedVehicleId
        ? {
            ...excludedOrderVehicles,
            [orderId]: Array.from(new Set([...(excludedOrderVehicles[orderId] || []), rejectedVehicleId])),
          }
        : excludedOrderVehicles;
      if (rejectedVehicleId) {
        setExcludedOrderVehicles(nextExcluded);
      }
      recordOptimizationDecision(
        orderId,
        'Overridden',
        rejectedVehicleId
          ? `Manager rejected ${rejectedVehicleId} for ${orderId}; re-evaluating with ML model`
          : `Manager rejected AI proposal for ${orderId}`
      );
      await runMlPredictSync({ excludedOverride: nextExcluded, silent: true }).catch(() => {});
    },
    [excludedOrderVehicles, recordOptimizationDecision, runMlPredictSync]
  );

  const refreshLiveTrafficForRoute = useCallback(
    async (
      originName = 'MIHAN Central Depot',
      destName = 'Sitabuldi Zero Mile',
      vehicleId?: string,
      silent = false
    ): Promise<TomTomTrafficSnapshot> => {
      setTrafficLoading(true);
      try {
        const oCoord = getLocationCoords(originName);
        const dCoord = getLocationCoords(destName);
        const fallbackKm = computeNagpurDistanceKm(oCoord, dCoord);
        const veh = vehicles.find((v) => v.id === vehicleId) || vehicles[0];
        const snap = await fetchTomTomRouteAndTraffic({
          apiKey: tomtomApiKey,
          originLat: oCoord.latitude,
          originLon: oCoord.longitude,
          destLat: dCoord.latitude,
          destLon: dCoord.longitude,
          fallbackDistanceKm: fallbackKm,
          vehicleMaxSpeedKmh: veh ? getVehicleMaxCruiseSpeedKmh(veh) : 60,
        });
        setLiveTraffic(snap);
        if (!silent) {
          if (snap.source === 'tomtom_live') {
            addToast(
              'TomTom Live Traffic Updated',
              `${snap.currentSpeedKmh} km/h • ${snap.congestionLevel} (+${snap.trafficDelayMin} min delay)`,
              'success'
            );
          } else if (snap.errorNote) {
            addToast('Traffic Fallback Active', `${snap.errorNote}. Using local Nagpur traffic estimate.`, 'warning');
          }
        }
        return snap;
      } finally {
        setTrafficLoading(false);
      }
    },
    [tomtomApiKey, vehicles, addToast]
  );

  useEffect(() => {
    refreshLiveTrafficForRoute('MIHAN Central Depot', 'Sitabuldi Zero Mile', INITIAL_VEHICLES[0]?.id, true);
    const hubs = NAGPUR_TRAFFIC_HUB_NAMES.map((areaName) => ({
      areaName,
      ...(PLACE_LATLNG[areaName] || { latitude: 21.1458, longitude: 79.0882 }),
    }));
    fetchNagpurHighTrafficAreas(tomtomApiKey, hubs).then(setTrafficZones).catch(() => {});
    // Fetch initial live TomTom corridor traffic & red zones once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadDeliveryRoutesTraffic = useCallback(async (): Promise<RouteTrafficOverlay[]> => {
    setTrafficLoading(true);
    try {
      const candidates: Array<{
        routeId: string;
        vehicleId: string;
        label: string;
        origin: string;
        destination: string;
      }> = [];

      tripPlans.forEach((plan) => {
        const deliveryStops = plan.stops.filter((st) => st.kind !== 'charge');
        if (deliveryStops.length > 0) {
          let prevLoc = plan.startLocation;
          deliveryStops.slice(0, 2).forEach((st, idx) => {
            candidates.push({
              routeId: `${plan.vehicleId}-${st.orderId || idx}`,
              vehicleId: plan.vehicleId,
              label: `${plan.vehicleId} (${st.orderId || 'Trip'})`,
              origin: prevLoc,
              destination: st.location,
            });
            prevLoc = st.location;
          });
        }
      });

      journeys.forEach((j) => {
        if (j.status !== 'Completed' && !candidates.some((c) => c.vehicleId === j.vehicleId)) {
          candidates.push({
            routeId: j.id,
            vehicleId: j.vehicleId,
            label: `${j.vehicleId} (${j.id})`,
            origin: j.origin,
            destination: j.destination,
          });
        }
      });

      const capped = candidates.slice(0, 8);
      const hubCoords = NAGPUR_TRAFFIC_HUB_NAMES.map((areaName) => ({
        areaName,
        ...(PLACE_LATLNG[areaName] || { latitude: 21.1458, longitude: 79.0882 }),
      }));

      const [zones, rawOverlays] = await Promise.all([
        fetchNagpurHighTrafficAreas(tomtomApiKey, hubCoords),
        Promise.all(
          capped.map(async (item): Promise<RouteTrafficOverlay> => {
            const oCoord = getLocationCoords(item.origin, item.vehicleId);
            const dCoord = getLocationCoords(item.destination);
            const fallbackKm = computeNagpurDistanceKm(oCoord, dCoord);
            const veh = vehicles.find((v) => v.id === item.vehicleId);
            const snap = await fetchTomTomRouteAndTraffic({
              apiKey: tomtomApiKey,
              originLat: oCoord.latitude,
              originLon: oCoord.longitude,
              destLat: dCoord.latitude,
              destLon: dCoord.longitude,
              fallbackDistanceKm: fallbackKm,
              vehicleMaxSpeedKmh: veh ? getVehicleMaxCruiseSpeedKmh(veh) : 60,
            });
            return {
              routeId: item.routeId,
              vehicleId: item.vehicleId,
              label: item.label,
              origin: item.origin,
              destination: item.destination,
              polyline: snap.routePolyline && snap.routePolyline.length >= 2 ? snap.routePolyline : [oCoord, dCoord],
              highTrafficSegments: snap.highTrafficSegments,
              color: congestionColor(snap.congestionLevel),
              speedKmh: snap.currentSpeedKmh,
              delayMin: snap.trafficDelayMin,
              congestionLevel: snap.congestionLevel,
              distanceKm: snap.distanceKm,
              source: snap.source,
            };
          })
        ),
      ]);

      // Flag any route entering a High-Traffic Red Area with a visible red approach segment
      const highZoneNames = zones.filter((z) => z.isHighTraffic);
      const overlays = rawOverlays.map((rt) => {
        const matchedZone = highZoneNames.find(
          (z) =>
            rt.origin.toLowerCase().includes(z.areaName.split(' ')[0].toLowerCase()) ||
            rt.destination.toLowerCase().includes(z.areaName.split(' ')[0].toLowerCase())
        );
        if (!matchedZone) return rt;
        const pts = rt.polyline;
        const existingSegs = rt.highTrafficSegments || [];
        if (pts.length >= 4 && existingSegs.length === 0) {
          const isDestCongested = rt.destination.toLowerCase().includes(matchedZone.areaName.split(' ')[0].toLowerCase());
          const tailSeg = isDestCongested ? pts.slice(Math.floor(pts.length * 0.65)) : pts.slice(0, Math.ceil(pts.length * 0.35));
          return {
            ...rt,
            highTrafficSegments: [tailSeg],
          };
        }
        return rt;
      });

      setTrafficZones(zones);
      setRouteTrafficOverlays(overlays);
      setShowTrafficOnMap(true);

      if (overlays.length > 0) {
        const liveCount = overlays.filter((o) => o.source === 'tomtom_live').length;
        const redCount = zones.filter((z) => z.isHighTraffic).length;
        const avgSpeed = Math.round(overlays.reduce((a, o) => a + o.speedKmh, 0) / overlays.length);
        const maxDelay = Math.max(...overlays.map((o) => o.delayMin));
        const hasSevere = overlays.some((o) => o.congestionLevel === 'Severe');
        const hasHeavy = overlays.some((o) => o.congestionLevel === 'Heavy');
        const hasMod = overlays.some((o) => o.congestionLevel === 'Moderate');
        setLiveTraffic((prev) => ({
          ...prev,
          source: liveCount > 0 ? 'tomtom_live' : 'nagpur_traffic_estimate',
          currentSpeedKmh: avgSpeed,
          trafficDelayMin: maxDelay,
          congestionLevel: hasSevere ? 'Severe' : hasHeavy ? 'Heavy' : hasMod ? 'Moderate' : 'Smooth',
          checkedAt: new Date().toTimeString().slice(0, 5),
        }));
        addToast(
          liveCount > 0 ? 'TomTom Traffic & Red Zones Active' : 'Nagpur Traffic & Red Zones Active',
          `${overlays.length} real routes mapped • ${redCount} high-traffic red areas`,
          redCount > 0 ? 'warning' : 'success'
        );
      }
      return overlays;
    } finally {
      setTrafficLoading(false);
    }
  }, [tripPlans, journeys, vehicles, tomtomApiKey, addToast]);

  const subscribeToPlan = useCallback(
    (planId: SubscriptionPlanId, paymentMethod = 'Visa Corporate •••• 4242') => {
      const chosen = SUBSCRIPTION_PLANS.find((p) => p.id === planId) || SUBSCRIPTION_PLANS[0];
      const now = new Date();
      const renew = new Date(now);
      renew.setMonth(renew.getMonth() + chosen.durationMonths);
      const startIso = now.toISOString().slice(0, 10);
      const renewIso = renew.toISOString().slice(0, 10);

      setSubscription((prev) => ({
        activePlanId: chosen.id,
        planName: chosen.name,
        priceUsd: chosen.priceUsd,
        durationMonths: chosen.durationMonths,
        status: 'Active',
        startedOn: startIso,
        renewsOn: renewIso,
        autoRenew: true,
        paymentMethod,
        invoices: [
          {
            id: `INV-${9002 + prev.invoices.length}`,
            date: startIso,
            planName: `${chosen.name} ($${chosen.priceUsd} / ${chosen.durationMonths} mo)`,
            amountUsd: chosen.priceUsd,
            status: 'Paid',
          },
          ...prev.invoices,
        ],
      }));
      addToast(
        'Subscription Activated',
        `Paid $${chosen.priceUsd} for ${chosen.name} (${chosen.durationMonths} month${chosen.durationMonths > 1 ? 's' : ''}).`,
        'success'
      );
    },
    [addToast]
  );

  const importBulkExcelData = useCallback(
    (params: {
      evs?: ImportedEvInput[];
      parcels?: ImportedParcelInput[];
      autoAllocateParcels?: boolean;
    }) => {
      const { evs = [], parcels = [], autoAllocateParcels = true } = params;

      // 1. Merge imported EVs cleanly (generating sequential IDs if omitted)
      const existingIds = new Set(vehicles.map((v) => v.id));
      let evCounter = 200 + vehicles.length;
      const newVehicles: Vehicle[] = [];
      evs.forEach((evIn) => {
        let id = evIn.id?.trim().toUpperCase();
        while (!id || existingIds.has(id)) {
          evCounter += 1;
          id = `EV-${evCounter}`;
        }
        existingIds.add(id);
        newVehicles.push({ ...evIn, id });
      });

      const mergedVehicles = newVehicles.length > 0 ? [...vehicles, ...newVehicles] : vehicles;
      if (newVehicles.length > 0) {
        setVehicles(mergedVehicles);
        setCompany((prev) => ({ ...prev, fleetSize: Math.max(prev.fleetSize, mergedVehicles.length) }));
      }

      // 2. Convert imported Parcels to Orders & Deliveries + optionally allocate to Available EVs
      const parcelBuilt = buildParcelRecords(parcels, orders.length + deliveries.length);
      const summaryLines: string[] = [];
      let assignedParcels = 0;
      let busyParcels = 0;

      // Track working payload & single-batch allocation capacity per EV
      const assignedCountByEv: Record<string, number> = {};
      const newOrders: PDVRPOrder[] = [];
      const newDeliveries: Delivery[] = [];
      const newJourneys: Journey[] = [];

      parcelBuilt.forEach(({ order, delivery }) => {
        if (!autoAllocateParcels) {
          newOrders.push(order);
          newDeliveries.push(delivery);
          return;
        }

        const candidatePool = mergedVehicles.filter((v) => (assignedCountByEv[v.id] || 0) < 1);
        const alloc = allocateVehicleByLocation({
          vehicles: candidatePool,
          drivers,
          stations,
          journeys,
          orders,
          pickupLocation: order.pickupLocation,
          dropLocation: order.dropLocation,
          payloadKg: order.weightKg,
          requiresReefer: order.requiresReefer,
          distanceOverrideKm: order.distanceKm,
        });

        if (alloc.recommendation && !alloc.allBusy) {
          const rec = alloc.recommendation;
          assignedCountByEv[rec.vehicle.id] = (assignedCountByEv[rec.vehicle.id] || 0) + 1;
          assignedParcels += 1;
          newOrders.push({
            ...order,
            status: 'Assigned',
            assignedVehicleId: rec.vehicle.id,
          });
          newDeliveries.push({
            ...delivery,
            status: 'Assigned',
            vehicleId: rec.vehicle.id,
            driverId: rec.driver.id,
          });
          newJourneys.push({
            id: `JRN-${550 + journeys.length + newJourneys.length + 1}`,
            driverId: rec.driver.id,
            vehicleId: rec.vehicle.id,
            origin: order.pickupLocation,
            destination: order.dropLocation,
            scheduledDeparture: `2026-12-20 ${order.windowStart}`,
            expectedArrival: `2026-12-20 ${order.windowEnd}`,
            distanceKm: rec.totalDistanceKm,
            initialBatteryPct: rec.vehicle.currentBatteryPct,
            expectedEnergyKwh: rec.estimatedEnergyKwh,
            expectedArrivalBatteryPct: rec.expectedArrivalBatteryPct,
            status: 'Scheduled',
            estimatedDurationMin: rec.estimatedDurationMin,
            recommendedStationId: rec.recommendedStation?.id,
          });
          summaryLines.push(
            `${order.id} → ${rec.vehicle.id} (${rec.deadheadKm} km away, drop -${rec.batteryDropPct}% → ${rec.expectedArrivalBatteryPct}%)`
          );
        } else {
          busyParcels += 1;
          newOrders.push(order);
          newDeliveries.push({ ...delivery, vehicleId: 'Busy', driverId: 'Pending' });
          summaryLines.push(`${order.id} → Busy (no available matching EV right now)`);
        }
      });

      const mergedOrders = newOrders.length > 0 ? [...newOrders, ...orders] : orders;
      if (newOrders.length > 0) setOrders(mergedOrders);
      if (newDeliveries.length > 0) setDeliveries((prev) => [...newDeliveries, ...prev]);
      if (newJourneys.length > 0) setJourneys((prev) => [...newJourneys, ...prev]);

      setTripPlans(buildCompleteTripPlans(mergedVehicles, drivers, mergedOrders, stations));
      if (!autoAllocateParcels && newOrders.length > 0) {
        runMlPredictSync({
          vehiclesOverride: mergedVehicles,
          ordersOverride: mergedOrders,
          silent: true,
        }).catch(() => {});
      }

      addToast(
        'Excel Import Complete',
        `+${newVehicles.length} EVs, +${newOrders.length} Parcels (${assignedParcels} assigned${busyParcels > 0 ? `, ${busyParcels} Busy` : ''})`,
        busyParcels > 0 ? 'warning' : 'success'
      );

      return {
        addedEvs: newVehicles.length,
        addedParcels: newOrders.length,
        assignedParcels,
        busyParcels,
        summaryLines,
      };
    },
    [vehicles, orders, deliveries, drivers, stations, journeys, addToast]
  );

  const toggleSubscriptionAutoRenew = useCallback(() => {
    setSubscription((prev) => {
      const next = !prev.autoRenew;
      addToast('Auto-Renew Updated', next ? 'Auto-renew enabled.' : 'Auto-renew turned off.', 'info');
      return { ...prev, autoRenew: next };
    });
  }, [addToast]);

  const cancelSubscription = useCallback(() => {
    setSubscription((prev) => ({ ...prev, status: 'Cancelled', autoRenew: false }));
    addToast('Subscription Cancelled', 'Access remains active until end of billing period.', 'warning');
  }, [addToast]);

  return (
    <AppContext.Provider
      value={{
        auth,
        loginManager,
        loginDriver,
        registerCompany,
        logout,
        company,
        updateCompany,
        vehicles,
        addVehicle,
        updateVehicle,
        deleteVehicle,
        drivers,
        addDriver,
        updateDriver,
        completePasswordChange,
        journeys,
        addJourney,
        updateJourney,
        transitionJourneyStatus,
        stations,
        addStation,
        updateStation,
        optimizationHistory,
        addOptimizationResult,
        updateOptimizationStatus,
        toasts,
        addToast,
        dismissToast,
        deliveries,
        addDelivery,
        updateDeliveryStatus,
        maintenanceRecords,
        addMaintenanceRecord,
        completeMaintenance,
        expenses,
        addExpense,
        notifications,
        markNotificationRead,
        clearNotifications,
        chargingSessions,
        startChargingSession,
        endChargingSession,
        orders,
        depotGrid,
        toggleDepotDerate,
        activeStressTest,
        setStressProfile,
        injectUrgentSurge,
        overrideAuditLogs,
        recordOptimizationDecision,
        isOfflineMode,
        setIsOfflineMode,
        offlineQueue,
        submitDriverTelemetry,
        syncOfflineQueue,
        mlServerUrl,
        setMlServerUrl,
        mlStatus,
        mlLoading,
        mlError,
        mlHealth,
        mlScenarioId,
        mlPlan,
        mlOrderPredictions,
        mlCompare,
        mlSessionId,
        mlSessionPolicy,
        mlLiveState,
        mlFeedback,
        checkMlHealth,
        syncSyntheticDataToMl,
        modifyMlAssignment,
        approveAndDispatchMlPlan,
        startMlLiveSession,
        stepMlLiveSession,
        triggerMlDisruption,
        injectMlLiveOrder,
        learnFromMlFeedback,
        fetchDriverMlView,
        stopMlLiveSession,
        focusedVehicleId,
        setFocusedVehicleId,
        tripPlans,
        refreshTripPlans,
        updateTripPlanManually,
        allocateAndScheduleOrder,
        importBulkExcelData,
        createPendingOrder,
        excludedOrderVehicles,
        acceptOrderAllocation,
        rejectOrderAllocation,
        tomtomApiKey,
        setTomtomApiKey,
        liveTraffic,
        trafficLoading,
        showTrafficOnMap,
        setShowTrafficOnMap,
        routeTrafficOverlays,
        trafficZones,
        loadDeliveryRoutesTraffic,
        refreshLiveTrafficForRoute,
        subscription,
        subscribeToPlan,
        toggleSubscriptionAutoRenew,
        cancelSubscription,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
};
