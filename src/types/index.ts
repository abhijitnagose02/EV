export type UserRole = 'manager' | 'driver';

export type VehicleStatus = 'Available' | 'On Journey' | 'Charging' | 'Maintenance';
export type DriverStatus = 'Active' | 'On Journey' | 'Off Duty' | 'Inactive';
export type JourneyStatus = 'Scheduled' | 'Active' | 'Paused' | 'Completed';
export type StationOwnerType = 'Company-Owned' | 'Public' | 'Partner';
export type StationAvailability = 'Available' | 'Limited' | 'Full' | 'Offline';

export interface CompanyInfo {
  companyId: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  pinCode: string;
  type: string;
  fleetSize: number;
  website?: string;
  managerName: string;
  managerEmail: string;
  managerPhone: string;
  managerDesignation: string;
}

export type ConnectorType = 'CCS2' | 'Type 2' | 'Bharat DC-001' | 'Proprietary 3W' | 'CHAdeMO' | 'GB/T';

export interface Vehicle {
  id: string;
  registrationNumber: string;
  model: string;
  batteryCapacityKwh: number;
  currentBatteryPct: number;
  estimatedRangeKm: number;
  maxRangeKm: number;
  chargingType: ConnectorType;
  maxChargingPowerKw: number;
  status: VehicleStatus;
  assignedDriverId?: string;
  location: string;
  efficiencyKwhPerKm: number;
  odometerKm: number;
  batteryHealthPct: number;
  curbWeightKg?: number;
  maxPayloadKg?: number;
  reeferCapable?: boolean;
  reeferKw?: number;
  socMinPct?: number;
}

export interface Driver {
  id: string;
  companyId: string;
  name: string;
  email: string;
  phone: string;
  licenseNumber: string;
  assignedVehicleId?: string;
  status: DriverStatus;
  totalJourneys: number;
  accountStatus: 'Active' | 'Deactivated';
  avgEfficiencyScore: number; // 0-100
  totalEnergyUsedKwh: number;
  joinedDate: string;
  mustChangePassword?: boolean;
  tempPassword?: string;
}

export interface Journey {
  id: string;
  driverId: string;
  vehicleId: string;
  origin: string;
  destination: string;
  scheduledDeparture: string;
  expectedArrival: string;
  distanceKm: number;
  initialBatteryPct: number;
  expectedEnergyKwh: number;
  actualEnergyKwh?: number;
  expectedArrivalBatteryPct: number;
  finalBatteryPct?: number;
  status: JourneyStatus;
  estimatedDurationMin: number;
  recommendedStationId?: string;
}

export interface ChargingStation {
  id: string;
  name: string;
  location: string;
  city: string;
  ownerType: StationOwnerType;
  chargingTypes: ConnectorType[];
  totalConnectors: number;
  availableConnectors: number;
  maxPowerKw: number;
  availability: StationAvailability;
  costPerKwh: number; // INR / USD display
  distanceFromCenterKm: number;
  compatibleModels: string[];
  peakQueueMin?: number;
}

export interface OptimizationResult {
  id: string;
  generatedAt: string;
  vehicleId: string;
  driverId: string;
  origin: string;
  destination: string;
  departureTime: string;
  originalDistanceKm: number;
  optimizedDistanceKm: number;
  originalEnergyKwh: number;
  predictedEnergyKwh: number;
  expectedArrivalBatteryPct: number;
  recommendedStationId: string;
  recommendedStationName: string;
  estimatedChargingMin: number;
  originalChargingCost: number;
  estimatedChargingCost: number;
  energySavedPct: number;
  status: 'Pending Review' | 'Approved' | 'Overridden';
}

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  type: 'success' | 'info' | 'warning' | 'error';
}

export type ManagerRoute =
  | 'dashboard'
  | 'company'
  | 'fleet'
  | 'drivers'
  | 'journeys'
  | 'charging'
  | 'optimization'
  | 'service_expenses'
  | 'subscription'
  | 'settings';

export type SubscriptionPlanId = 'monthly_1' | 'quarterly_3' | 'semiannual_6' | 'annual_12';

export interface SubscriptionPlanOption {
  id: SubscriptionPlanId;
  name: string;
  durationMonths: number;
  priceUsd: number;
  effectiveMonthlyUsd: number;
  savingsLabel?: string;
  badge?: string;
  features: string[];
}

export interface ManagerSubscriptionState {
  activePlanId: SubscriptionPlanId;
  planName: string;
  priceUsd: number;
  durationMonths: number;
  status: 'Active' | 'Cancelled';
  startedOn: string;
  renewsOn: string;
  autoRenew: boolean;
  paymentMethod: string;
  invoices: Array<{
    id: string;
    date: string;
    planName: string;
    amountUsd: number;
    status: 'Paid';
  }>;
}

export type DriverRoute =
  | 'home'
  | 'vehicle'
  | 'journey'
  | 'charging'
  | 'history'
  | 'profile';

export type DeliveryStatus = 'Pending' | 'Assigned' | 'Picked Up' | 'In Transit' | 'Delivered' | 'Cancelled';
export type Priority = 'Low' | 'Medium' | 'High' | 'Critical';

export interface Delivery {
  id: string;
  customerName: string;
  customerPhone: string;
  pickupLocation: string;
  dropLocation: string;
  packageDetails: string;
  priority: Priority;
  driverId: string;
  vehicleId: string;
  expectedTime: string;
  status: DeliveryStatus;
  notes?: string;
  proofCaptured?: boolean;
}

export interface MaintenanceRecord {
  id: string;
  vehicleId: string;
  title: string;
  category: 'Battery Check' | 'Tire Service' | 'Brake System' | 'Software Update' | 'Thermal Cooling' | 'Breakdown';
  priority: Priority;
  status: 'Scheduled' | 'In Progress' | 'Completed';
  scheduledDate: string;
  cost: number;
  notes: string;
}

export interface ExpenseRecord {
  id: string;
  date: string;
  category: 'Charging' | 'Maintenance' | 'Journey' | 'Toll & Parking';
  vehicleId: string;
  description: string;
  amount: number;
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  category: 'Battery' | 'Maintenance' | 'Journey' | 'Charging' | 'Delivery' | 'System';
  timestamp: string;
  read: boolean;
  role: 'manager' | 'driver' | 'both';
}

export interface ChargingSession {
  id: string;
  vehicleId: string;
  driverId: string;
  stationId: string;
  stationName: string;
  startedAt: string;
  endedAt?: string;
  energyAddedKwh: number;
  durationMin: number;
  cost: number;
  active: boolean;
  targetSocPct?: number;
}

export type PDVRPOrderType = 'PICKUP' | 'DELIVERY' | 'COMBINED';
export type StressProfileId = 'BASELINE' | 'HIGH_HEAT_42C' | 'DEGRADED_SOH_82' | 'PEAK_SURGE_DERATE';

export interface PDVRPOrder {
  id: string;
  type: PDVRPOrderType;
  pickupLocation: string;
  dropLocation: string;
  weightKg: number;
  requiresReefer: boolean;
  windowStart: string;
  windowEnd: string;
  distanceKm: number;
  priority: Priority;
  status: 'Pending' | 'Assigned' | 'Picked Up' | 'Completed';
  assignedVehicleId?: string;
  isUrgentSurge?: boolean;
}

export interface DepotGridState {
  sanctionedLoadKw: number;
  deratedLoadKw: number;
  activeCapKw: number;
  currentLoadKw: number;
  gridStatus: 'NORMAL' | 'DERATED';
  ambientTempC: number;
}

export interface OfflineDriverEvent {
  clientEventId: string;
  seq: number;
  recordedAt: string;
  type: 'STOP_ARRIVED' | 'SOC_SNAPSHOT' | 'CHARGE_LOG' | 'SOS_BREAKDOWN';
  vehicleId: string;
  driverId: string;
  reportedSocPct?: number;
  reportedKwhAdded?: number;
  note?: string;
  synced: boolean;
  sanityFlagged?: boolean;
  sanityReason?: string;
}

export interface OverrideAuditEntry {
  id: string;
  runId: string;
  timestamp: string;
  reason: string;
  decision: 'Approved' | 'Overridden';
}

